import {
  TournamentMatchStage,
  TournamentMatchStatus,
  TournamentMode,
  TournamentStatus,
  TournamentTeamStatus,
} from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import { ErrorCodes } from '../../fastify/errors/customErrors'
import { checkStart, generateMatches } from './generateMatches'
import { applyResult, dropOut, normalizeResult } from './results'
import { cloneMatches } from './settle'
import { isTournamentFinished } from './standings'
import TournamentError from './TournamentError'
import type {
  EngineMatch,
  EngineTeam,
  EngineTournament,
  MatchResultEntry,
  ResultInput,
  StateChange,
  StateTeam,
  TournamentState,
} from './types'

const { REGISTRATION, CHECK_IN, RUNNING } = TournamentStatus
const { REGISTERED, CHECKED_IN, PLAYING, NOT_STARTED, WITHDRAWN } =
  TournamentTeamStatus
const { PENDING, READY, REPORTED, DISPUTED } = TournamentMatchStatus

// What a client saw of a match before it acted on it. The routes require it, the seed and the specs act on the state
// they hold and leave it out.
export interface LoadedMatch {
  status?: TournamentMatchStatus
  teams: ResultInput[]
}

// The state changes are pure: they read the state, throw a TournamentError when the change is not allowed and
// otherwise return what to store, the matches as their complete new list. The repository runs one in a locked
// transaction and stores the difference.

// The teams the engine ranks: the ones that play and the ones that dropped out of a Swiss tournament, which stay in its
// standings. A team that plays got its seed when the tournament started.
export const toEngineTeams = (
  teams: readonly Pick<StateTeam, 'id' | 'status' | 'seed'>[],
): EngineTeam[] =>
  teams
    .filter((team) => team.status === PLAYING || team.status === WITHDRAWN)
    .map((team) => {
      if (team.seed === null) {
        throw new Error(`Team ${team.id} plays without a seed`)
      }

      return team.status === WITHDRAWN
        ? { id: team.id, seed: team.seed, isWithdrawn: true }
        : { id: team.id, seed: team.seed }
    })

// The engine's view of the tournament: the teams it ranks, with their seeds
export const toEngineTournament = (
  state: TournamentState,
): EngineTournament => ({
  mode: state.mode,
  settings: state.settings,
  teams: toEngineTeams(state.teams),
  matches: state.matches,
})

const shuffle = <T>(items: T[], random: () => number): T[] => {
  const shuffled = [...items]

  // Fisher-Yates
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const other = Math.floor(random() * (index + 1))
    const swapped = shuffled[index]

    shuffled[index] = shuffled[other]
    shuffled[other] = swapped
  }

  return shuffled
}

// The complete teams (and, when started from the check-in, the checked in ones) start to play, the rest does not. The
// seeded teams get the first seeds by their seed, the unseeded ones follow in an order drawn with random. They are
// sorted before they are shuffled, so the draw does not depend on the order the teams were read in.
export const startTournament = (
  state: TournamentState,
  random: () => number,
): StateChange => {
  if (state.status !== REGISTRATION && state.status !== CHECK_IN) {
    throw new TournamentError(ErrorCodes.tournamentNotOpen)
  }

  const needsCheckIn = state.status === CHECK_IN
  const playing = state.teams.filter(
    (team) =>
      team.memberUserIds.length >= state.minTeamSize &&
      (!needsCheckIn || team.status === CHECKED_IN),
  )
  const error = checkStart(state.mode, state.settings, playing.length)

  if (error) {
    throw new TournamentError(error)
  }

  const seeded = playing
    .flatMap((team) => (team.seed === null ? [] : [{ team, seed: team.seed }]))
    .sort((a, b) => a.seed - b.seed || a.team.id - b.team.id)
    .map(({ team }) => team)
  const unseeded = playing
    .filter((team) => team.seed === null)
    .sort((a, b) => a.id - b.id)
  const ordered = [...seeded, ...shuffle(unseeded, random)]
  const seeds = new Map(ordered.map((team, index) => [team.id, index + 1]))

  return {
    status: RUNNING,
    teams: state.teams.map((team) => {
      const seed = seeds.get(team.id)

      return seed === undefined
        ? { id: team.id, status: NOT_STARTED, seed: null }
        : { id: team.id, status: PLAYING, seed }
    }),
    matches: generateMatches(
      state.mode,
      state.settings,
      ordered.map((team) => team.id),
    ),
  }
}

// A team that lost members while it played (a deleted user stays out of its team) is only registered again, as the
// check-in refuses an incomplete team and the start would leave it out without anyone being told to check in again
const statusAfterReset = (team: StateTeam, minTeamSize: number) => {
  switch (team.status) {
    case PLAYING:
    case WITHDRAWN:
      return team.memberUserIds.length >= minTeamSize ? CHECKED_IN : REGISTERED
    case NOT_STARTED:
      return REGISTERED
    default:
      return team.status
  }
}

// Takes the tournament back to the check-in: no matches, the complete teams that played checked in and keeping their
// seeds. A team without members, which stayed only because its matches needed it, goes, so it takes no place.
export const resetTournament = (state: TournamentState): StateChange => {
  if (state.status !== RUNNING && state.status !== TournamentStatus.DONE) {
    throw new TournamentError(ErrorCodes.tournamentNotRunning)
  }

  const isEmpty = (team: StateTeam) => team.memberUserIds.length === 0
  const removedTeamIds = state.teams.filter(isEmpty).map((team) => team.id)

  return {
    status: CHECK_IN,
    matches: [],
    teams: state.teams
      .filter((team) => !isEmpty(team))
      .map((team) => ({
        id: team.id,
        status: statusAfterReset(team, state.minTeamSize),
        seed: team.seed,
      })),
    ...(removedTeamIds.length ? { removedTeamIds } : {}),
  }
}

const assertRunning = (state: TournamentState) => {
  if (state.status !== RUNNING) {
    throw new TournamentError(ErrorCodes.tournamentNotRunning)
  }
}

const findMatchIn = (matches: EngineMatch[], matchKey: string): EngineMatch => {
  const match = matches.find((candidate) => candidate.key === matchKey)

  if (!match) {
    throw new TournamentError(ErrorCodes.notFound)
  }

  return match
}

const findMatch = (state: TournamentState, matchKey: string): EngineMatch =>
  findMatchIn(state.matches, matchKey)

// The id of the team in the match that the user is a member of. A guest is a member without a user, so no user is
// ever matched to one.
const teamOfUser = (
  state: TournamentState,
  match: EngineMatch,
  userId: number,
): number => {
  const team = state.teams.find(
    (candidate) =>
      candidate.memberUserIds.includes(userId) &&
      match.teams.some((entry) => entry.teamId === candidate.id),
  )

  if (!team) {
    throw new TournamentError(ErrorCodes.tournamentNotParticipant)
  }

  return team.id
}

// The match still has the status and the result the client loaded, so no one acts on a result they never saw: a
// team that reported again, or an admin who set the result meanwhile
const assertLoaded = (match: EngineMatch, loaded?: LoadedMatch) => {
  if (!loaded) {
    return
  }

  const isSameResult =
    loaded.teams.length === match.teams.length &&
    match.teams.every((team) =>
      loaded.teams.some(
        (entry) =>
          entry.teamId === team.teamId &&
          entry.score === team.score &&
          entry.rank === team.rank,
      ),
    )

  if (
    !isSameResult ||
    (loaded.status !== undefined && loaded.status !== match.status)
  ) {
    throw new TournamentError(ErrorCodes.tournamentMatchChanged)
  }
}

// What confirming and disputing have in common: a user of the other team than the one that reported the result
const findReportedMatch = (
  state: TournamentState,
  matchKey: string,
  userId: number,
  loaded?: LoadedMatch,
): EngineMatch => {
  assertRunning(state)

  const match = findMatch(state, matchKey)
  const teamId = teamOfUser(state, match, userId)

  if (match.status !== REPORTED) {
    throw new TournamentError(ErrorCodes.tournamentMatchNotReady)
  }

  if (match.reportedByTeamId === teamId) {
    throw new TournamentError(ErrorCodes.tournamentOwnReport)
  }

  assertLoaded(match, loaded)

  return match
}

// A team of the match reports its result, which waits for the other team to confirm or dispute it. The reporting team
// can report again until then.
export const reportResult = (
  state: TournamentState,
  matchKey: string,
  userId: number,
  input: ResultInput[],
): StateChange => {
  assertRunning(state)

  const match = findMatch(state, matchKey)
  const teamId = teamOfUser(state, match, userId)

  if (
    match.status !== READY &&
    !(match.status === REPORTED && match.reportedByTeamId === teamId)
  ) {
    throw new TournamentError(ErrorCodes.tournamentMatchNotReady)
  }

  const result = normalizeResult(toEngineTournament(state), match, input)
  const matches = cloneMatches(state.matches)
  const reported = findMatchIn(matches, matchKey)

  reported.teams.forEach((team) => {
    const entry = result.find((candidate) => candidate.teamId === team.teamId)

    team.score = entry?.score ?? null
    team.rank = entry?.rank ?? null
  })
  reported.status = REPORTED
  reported.reportedByTeamId = teamId

  return { matches }
}

// The other team agrees with the reported result: it counts, the teams move on
export const confirmResult = (
  state: TournamentState,
  matchKey: string,
  userId: number,
  loaded?: LoadedMatch,
): StateChange => {
  const match = findReportedMatch(state, matchKey, userId, loaded)
  const tournament = toEngineTournament(state)
  // The result was normalized when it was reported, so every team has its rank
  const result: MatchResultEntry[] = match.teams.map((team) => {
    if (team.rank === null) {
      throw new Error(`Team ${team.teamId} was reported without a rank`)
    }
    return { teamId: team.teamId, score: team.score, rank: team.rank }
  })
  const matches = applyResult(tournament, matchKey, result)

  return isTournamentFinished({ ...tournament, matches })
    ? { status: TournamentStatus.DONE, matches }
    : { matches }
}

// The other team does not agree: the match waits for an admin to set the result
export const disputeResult = (
  state: TournamentState,
  matchKey: string,
  userId: number,
  loaded?: LoadedMatch,
): StateChange => {
  findReportedMatch(state, matchKey, userId, loaded)

  const matches = cloneMatches(state.matches)

  findMatchIn(matches, matchKey).status = DISPUTED

  return { matches }
}

// An admin sets the result of a match, whatever it waits for, or corrects the result of a done one. A correction can
// finish a tournament that was not finished yet, or reopen one that was.
export const setResult = (
  state: TournamentState,
  matchKey: string,
  input: ResultInput[],
  loaded?: LoadedMatch,
): StateChange => {
  if (state.status !== RUNNING && state.status !== TournamentStatus.DONE) {
    throw new TournamentError(ErrorCodes.tournamentNotRunning)
  }

  const match = findMatch(state, matchKey)

  // Without both of its teams a result of the match would be called invalid
  if (match.status === PENDING || match.isBye) {
    throw new TournamentError(ErrorCodes.tournamentMatchNotReady)
  }

  assertLoaded(match, loaded)

  const tournament = toEngineTournament(state)
  const result = normalizeResult(tournament, match, input)
  const matches = applyResult(tournament, matchKey, result)

  return {
    status: isTournamentFinished({ ...tournament, matches })
      ? TournamentStatus.DONE
      : RUNNING,
    matches,
  }
}

// An admin takes a team out of a running Swiss tournament: it loses its open match and every round after it, and stays
// in the standings. The top cut has no rounds left to lose, so a team plays it out or loses there.
export const withdrawTeam = (
  state: TournamentState,
  teamId: number,
): StateChange => {
  if (state.mode !== TournamentMode.SWISS) {
    throw new TournamentError(ErrorCodes.tournamentWithdrawUnsupported)
  }

  assertRunning(state)

  const team = state.teams.find((candidate) => candidate.id === teamId)

  if (!team) {
    throw new TournamentError(ErrorCodes.notFound)
  }

  if (
    team.status !== PLAYING ||
    state.matches.some((match) => match.stage === TournamentMatchStage.PLAYOFFS)
  ) {
    throw new TournamentError(ErrorCodes.tournamentWithdrawUnsupported)
  }

  const tournament = dropOut(toEngineTournament(state), teamId)
  const teams = [{ id: teamId, status: WITHDRAWN, seed: team.seed }]

  return isTournamentFinished(tournament)
    ? { status: TournamentStatus.DONE, teams, matches: tournament.matches }
    : { teams, matches: tournament.matches }
}

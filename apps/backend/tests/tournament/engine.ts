import {
  TournamentMatchStatus,
  TournamentStatus,
  TournamentTeamStatus,
  type TournamentMatchStage,
  type TournamentMode,
} from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import {
  resolveTournamentSettings,
  type TournamentSettings,
} from '@repo/shared/src/api/gaming/tournaments/tournamentSettings'
import { generateMatches } from '../../src/services/tournament/generateMatches'
import { newMatchKey } from '../../src/services/tournament/matchKey'
import { applyResult } from '../../src/services/tournament/results'
import TournamentError from '../../src/services/tournament/TournamentError'
import type { ErrorCodes } from '../../src/fastify/errors/customErrors'
import type {
  EngineMatch,
  EngineTournament,
  TournamentState,
} from '../../src/services/tournament/types'

// A started tournament of the engine, team id = 100 + seed, so seed 1 is id 101
export const tournamentOf = (
  mode: TournamentMode,
  teamCount: number,
  settings: TournamentSettings = {},
): EngineTournament => {
  const resolved = resolveTournamentSettings(mode, settings)
  const teamIds = Array.from({ length: teamCount }, (_, index) => 101 + index)

  return {
    mode,
    settings: resolved,
    teams: teamIds.map((id, index) => ({ id, seed: index + 1 })),
    matches: generateMatches(mode, resolved, teamIds),
  }
}

// The match the engine generated at that place, it throws when there is none
export const find = (
  tournament: EngineTournament,
  stage: TournamentMatchStage,
  round: number,
  position: number,
  group: number | null = null,
): EngineMatch => {
  const match = tournament.matches.find(
    (candidate) => candidate.key === newMatchKey(stage, group, round, position),
  )

  if (!match) {
    throw new Error(`no match ${stage} ${group} ${round} ${position}`)
  }

  return match
}

export const teamsBySlot = (match: EngineMatch) =>
  [...match.teams].sort((a, b) => a.slot - b.slot).map((team) => team.teamId)

// Applies the ranks (and scores) given in slot order
export const play = (
  tournament: EngineTournament,
  key: string,
  ranks: number[],
  scores: (number | null)[] = [],
): EngineTournament => {
  const match = tournament.matches.find((candidate) => candidate.key === key)!
  const result = [...match.teams]
    .sort((a, b) => a.slot - b.slot)
    .map((team, index) => ({
      teamId: team.teamId,
      score: scores[index] ?? null,
      rank: ranks[index],
    }))

  return { ...tournament, matches: applyResult(tournament, key, result) }
}

// The better seed (the lower id) wins, by 1:0 in a 1v1
export const playBySeed = (
  tournament: EngineTournament,
  match: EngineMatch,
): EngineTournament => {
  const teams = teamsBySlot(match)
  const ranks = teams.map(
    (teamId) => teams.filter((other) => other < teamId).length + 1,
  )

  return play(
    tournament,
    match.key,
    ranks,
    teams.length === 2 ? ranks.map((rank) => (rank === 1 ? 1 : 0)) : [],
  )
}

// Plays the ready matches until none is left, which ends a tournament that can be played to the end. playMatch picks
// one of the ready matches and plays it, by default the first one in the match list, the better seed winning.
export const playOut = (
  tournament: EngineTournament,
  playMatch: (
    current: EngineTournament,
    ready: EngineMatch[],
  ) => EngineTournament = (current, ready) => playBySeed(current, ready[0]),
): EngineTournament => {
  let current = tournament

  for (let step = 0; step < 10_000; step += 1) {
    const ready = current.matches.filter(
      (match) => match.status === TournamentMatchStatus.READY,
    )

    if (ready.length === 0) {
      return current
    }

    current = playMatch(current, ready)
  }

  throw new Error('the tournament does not end')
}

// The user of the one member of a team in stateOf: the team id times 10, so team 101 has user 1010
export const userOf = (teamId: number) => teamId * 10

// The stored state of a started engine tournament: every team plays and has one member
export const stateOf = (
  tournament: EngineTournament,
  status: TournamentStatus = TournamentStatus.RUNNING,
): TournamentState => ({
  mode: tournament.mode,
  status,
  settings: tournament.settings,
  minTeamSize: 1,
  teams: tournament.teams.map((team) => ({
    id: team.id,
    status: TournamentTeamStatus.PLAYING,
    seed: team.seed,
    memberUserIds: [userOf(team.id)],
  })),
  matches: tournament.matches,
})

// The code of the TournamentError the action throws, undefined when it does not throw
export const errorOf = (action: () => unknown): ErrorCodes | undefined => {
  try {
    action()
  } catch (error) {
    if (error instanceof TournamentError) {
      return error.code
    }

    throw error
  }

  return undefined
}

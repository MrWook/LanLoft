import {
  TournamentMatchStage,
  TournamentMatchStatus,
  TournamentMode,
  TournamentTeamStatus,
} from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import {
  swissRoundCount,
  type ResolvedTournamentSettings,
} from '@repo/shared/src/api/gaming/tournaments/tournamentSettings'
import { addThirdPlaceMatch, generateElimination } from './generateElimination'
import { createSwissRound } from './generateSwiss'
import { computeGroupStandings, seedOf } from './leagueTable'
import { advanceCount, createMatch, isEliminationStage } from './matchKey'
import { pairSwiss } from './pairSwiss'
import { swissStandings } from './swissTable'
import type { EngineMatch, EngineTournament } from './types'

const { PENDING, READY, DONE } = TournamentMatchStatus

export const cloneMatches = (matches: EngineMatch[]): EngineMatch[] =>
  matches.map((match) => ({
    ...match,
    teams: match.teams.map((team) => ({ ...team })),
  }))

// Moves the teams of a done match on: by rank, then slot, the first advanceCount to the next match, the rest to the
// loser's next match, each from that match's slot on
export const moveTeams = (
  match: EngineMatch,
  matches: EngineMatch[],
  settings: ResolvedTournamentSettings,
) => {
  const ordered = [...match.teams].sort(
    (a, b) =>
      (a.rank ?? Number.MAX_SAFE_INTEGER) -
        (b.rank ?? Number.MAX_SAFE_INTEGER) || a.slot - b.slot,
  )
  const advancing = advanceCount(match.stage, settings)

  const moveTo = (
    teams: typeof ordered,
    key: string | null,
    slot: number | null,
  ) => {
    const target = matches.find((candidate) => candidate.key === key)

    if (!target || slot === null) {
      return
    }

    teams.forEach((team, index) => {
      if (!target.teams.some((entry) => entry.teamId === team.teamId)) {
        target.teams.push({
          teamId: team.teamId,
          slot: slot + index,
          score: null,
          rank: null,
        })
      }
    })
  }

  moveTo(ordered.slice(0, advancing), match.nextKey, match.nextSlot)
  moveTo(ordered.slice(advancing), match.loserNextKey, match.loserNextSlot)
}

// A match that moves teams on is a bye when they would all move on anyway. A final decides the places of its teams,
// so it is played by any two of them.
const byeLimit = (match: EngineMatch, settings: ResolvedTournamentSettings) =>
  match.nextKey === null ? 1 : advanceCount(match.stage, settings)

// Byes and readiness of the elimination stages: a match waits until every match feeding it is done
const settleEliminationMatches = (
  matches: EngineMatch[],
  { settings }: EngineTournament,
): boolean => {
  const feeders = new Map<string, EngineMatch[]>()

  for (const match of matches) {
    for (const key of new Set([match.nextKey, match.loserNextKey])) {
      if (key !== null) {
        feeders.set(key, [...(feeders.get(key) ?? []), match])
      }
    }
  }

  let changed = false

  for (const match of matches) {
    if (
      !isEliminationStage(match.stage) ||
      (match.status !== PENDING && match.status !== READY)
    ) {
      continue
    }

    const isFed = (feeders.get(match.key) ?? []).every(
      (feeder) => feeder.status === DONE,
    )

    if (!isFed) {
      if (match.status === READY) {
        match.status = PENDING
        changed = true
      }
    } else if (match.teams.length <= byeLimit(match, settings)) {
      const bySlot = [...match.teams].sort((a, b) => a.slot - b.slot)

      bySlot.forEach((team, index) => {
        team.rank = index + 1
        team.score = null
      })
      match.isBye = true
      match.status = DONE
      moveTeams(match, matches, settings)
      changed = true
    } else if (match.status === PENDING) {
      match.status = READY
      changed = true
    }
  }

  return changed
}

// Group and round matches hold their teams from the start
const readyRoundMatches = (matches: EngineMatch[]): boolean => {
  let changed = false

  for (const match of matches) {
    if (
      (match.stage === TournamentMatchStage.GROUP ||
        match.stage === TournamentMatchStage.ROUND) &&
      match.status === PENDING
    ) {
      match.status = READY
      changed = true
    }
  }

  return changed
}

// Placement mode: the losers of a done round play for the places of that round in a bracket of their own, reseeded by
// their rank in the match they lost, then by seed. The bracket's group is the first place it decides.
const addPlacementBrackets = (
  matches: EngineMatch[],
  tournament: EngineTournament,
): boolean => {
  if (tournament.mode !== TournamentMode.PLACEMENT_ELIMINATION) {
    return false
  }

  const { settings } = tournament
  const brackets = new Map<string, EngineMatch[]>()

  for (const match of matches) {
    if (
      match.stage === TournamentMatchStage.BRACKET ||
      match.stage === TournamentMatchStage.PLACEMENT
    ) {
      const id = `${match.stage}:${match.group ?? 0}`

      brackets.set(id, [...(brackets.get(id) ?? []), match])
    }
  }

  let changed = false

  for (const bracket of brackets.values()) {
    const finalRound = Math.max(...bracket.map((match) => match.round))

    for (let round = 1; round < finalRound; round += 1) {
      const roundMatches = bracket.filter((match) => match.round === round)
      const { placeFrom } = roundMatches[0]

      if (
        placeFrom === null ||
        !roundMatches.every((match) => match.status === DONE) ||
        matches.some(
          (match) =>
            match.stage === TournamentMatchStage.PLACEMENT &&
            match.group === placeFrom,
        )
      ) {
        continue
      }

      const advancing = advanceCount(roundMatches[0].stage, settings)
      const losers = roundMatches
        .flatMap((match) => match.teams)
        .flatMap(({ teamId, rank }) =>
          rank !== null && rank > advancing ? [{ teamId, rank }] : [],
        )
        .sort(
          (a, b) =>
            a.rank - b.rank ||
            seedOf(tournament, a.teamId) - seedOf(tournament, b.teamId),
        )

      if (losers.length > 0) {
        matches.push(
          ...generateElimination({
            teamIds: losers.map((team) => team.teamId),
            matchSize: settings.matchSize ?? 2,
            advancePerMatch: settings.advancePerMatch,
            stage: TournamentMatchStage.PLACEMENT,
            group: placeFrom,
            placeFrom,
          }),
        )
        changed = true
      }
    }
  }

  return changed
}

// Groups + playoffs: once the group stage is done, the best advancePerGroup of every group play the playoffs, all group
// winners seeded first in group order, then the runners-up, and so on
const addPlayoffs = (
  matches: EngineMatch[],
  tournament: EngineTournament,
): boolean => {
  const groupMatches = matches.filter(
    (match) => match.stage === TournamentMatchStage.GROUP,
  )

  if (
    tournament.mode !== TournamentMode.GROUPS_PLAYOFFS ||
    groupMatches.length === 0 ||
    !groupMatches.every((match) => match.status === DONE) ||
    matches.some((match) => match.stage === TournamentMatchStage.PLAYOFFS)
  ) {
    return false
  }

  const { settings } = tournament
  const tables = [...new Set(groupMatches.map((match) => match.group))]
    .filter((group) => group !== null)
    .sort((a, b) => a - b)
    .map((group) => computeGroupStandings({ ...tournament, matches }, group))
  const teamIds = Array.from({ length: settings.advancePerGroup }, (_, place) =>
    tables.flatMap((table) => table[place]?.teamId ?? []),
  ).flat()
  const playoffs = generateElimination({
    teamIds,
    matchSize: 2,
    advancePerMatch: 1,
    stage: TournamentMatchStage.PLAYOFFS,
    group: null,
    placeFrom: 1,
  })

  matches.push(
    ...(settings.thirdPlaceMatch ? addThirdPlaceMatch(playoffs, 1) : playoffs),
  )

  return true
}

// Double elimination: the losers bracket's champion (slot 1) comes into the grand final with a loss, the winners
// bracket's (slot 0) without one. When the losers bracket's champion wins, both have lost once, so a second grand
// final decides. The first one then moves both teams there and no longer decides a place.
const addBracketReset = (
  matches: EngineMatch[],
  tournament: EngineTournament,
): boolean => {
  const grandFinal = matches.find(
    (match) =>
      match.stage === TournamentMatchStage.GRAND_FINAL && match.round === 1,
  )
  const losersChampion = grandFinal?.teams.find((team) => team.slot === 1)

  if (
    tournament.mode !== TournamentMode.DOUBLE_ELIMINATION ||
    grandFinal?.status !== DONE ||
    grandFinal.isBye ||
    losersChampion?.rank !== 1 ||
    grandFinal.nextKey !== null
  ) {
    return false
  }

  const reset = createMatch({
    stage: TournamentMatchStage.GRAND_FINAL,
    group: null,
    round: 2,
    position: 0,
    placeFrom: grandFinal.placeFrom,
  })

  // Each team keeps its slot: the winner of the first grand final moves to slot 1, its loser to slot 0
  grandFinal.nextKey = reset.key
  grandFinal.nextSlot = 1
  grandFinal.loserNextKey = reset.key
  grandFinal.loserNextSlot = 0
  matches.push(reset)
  moveTeams(grandFinal, matches, tournament.settings)

  return true
}

// Swiss: once every match of the last round is done, the teams that still play are paired for the next round, by
// their points and without a rematch. After the last round the best of them play the top cut, a single elimination
// seeded by the Swiss table; a withdrawn team is drawn for neither.
const addSwissRound = (
  matches: EngineMatch[],
  tournament: EngineTournament,
): boolean => {
  const rounds = matches.filter(
    (match) => match.stage === TournamentMatchStage.ROUND,
  )

  if (
    tournament.mode !== TournamentMode.SWISS ||
    rounds.length === 0 ||
    !rounds.every((match) => match.status === DONE) ||
    matches.some((match) => match.stage === TournamentMatchStage.PLAYOFFS)
  ) {
    return false
  }

  const { settings, teams } = tournament
  const lastRound = Math.max(...rounds.map((match) => match.round))
  const withdrawn = new Set(
    teams.filter((team) => team.isWithdrawn).map((team) => team.id),
  )
  const table = swissStandings({
    teams: teams.map((team) => ({
      id: team.id,
      seed: team.seed,
      status: withdrawn.has(team.id)
        ? TournamentTeamStatus.WITHDRAWN
        : TournamentTeamStatus.PLAYING,
    })),
    matches: rounds,
  }).filter((standing) => !withdrawn.has(standing.teamId))

  if (table.length < 2) {
    return false
  }

  if (lastRound < swissRoundCount(settings.rounds, teams.length)) {
    const byeTeamIds = new Set(
      rounds.flatMap((match) =>
        match.isBye ? match.teams.map((team) => team.teamId) : [],
      ),
    )
    const draw = pairSwiss(
      table.map((standing) => ({
        id: standing.teamId,
        halfPoints: standing.points * 2,
        seed: seedOf(tournament, standing.teamId),
        hadBye: byeTeamIds.has(standing.teamId),
      })),
      rounds.flatMap((match): [number, number][] => {
        const [first, second] = match.teams

        return match.isBye || match.teams.length !== 2
          ? []
          : [[first.teamId, second.teamId]]
      }),
    )

    matches.push(...createSwissRound(lastRound + 1, draw.pairs, draw.byeTeamId))

    return true
  }

  const cut = table.slice(0, settings.topCut)

  if (cut.length < 2) {
    return false
  }

  matches.push(
    ...generateElimination({
      teamIds: cut.map((standing) => standing.teamId),
      matchSize: 2,
      advancePerMatch: 1,
      stage: TournamentMatchStage.PLAYOFFS,
      group: null,
      placeFrom: 1,
    }),
  )

  return true
}

const STEPS: ((
  matches: EngineMatch[],
  tournament: EngineTournament,
) => boolean)[] = [
  settleEliminationMatches,
  readyRoundMatches,
  addPlacementBrackets,
  addPlayoffs,
  addBracketReset,
  addSwissRound,
]

// Everything that follows from the results without anyone playing: byes, which matches are ready, and the matches
// that are generated once the matches before them are done. Repeats until nothing changes.
export const settle = (tournament: EngineTournament): EngineMatch[] => {
  const matches = cloneMatches(tournament.matches)
  let changed = true

  while (changed) {
    changed = false

    for (const step of STEPS) {
      if (step(matches, tournament)) {
        changed = true
      }
    }
  }

  return matches
}

import {
  TournamentMatchStage,
  TournamentMatchStatus,
  TournamentMode,
} from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import type { ResolvedTournamentSettings } from '@repo/shared/src/api/gaming/tournaments/tournamentSettings'
import type { TournamentStandingRow } from '@repo/shared/src/api/gaming/tournaments/tournamentStanding.schema'
import {
  computeGroupStandings,
  computeLeagueTable,
  seedOf,
} from './leagueTable'
import { advanceCount, isEliminationStage } from './matchKey'
import { settle } from './settle'
import type { EngineMatch, EngineTournament } from './types'

const { DONE } = TournamentMatchStatus

// The matches somebody played: a bye finished on its own and counts as neither played nor won
const playedMatches = (tournament: EngineTournament): EngineMatch[] =>
  tournament.matches.filter((match) => match.status === DONE && !match.isBye)

// Every match is done and settle has nothing left to add: no playoffs waiting to be drawn, no placement bracket to
// generate. A tournament without matches has not started.
export const isTournamentFinished = (tournament: EngineTournament): boolean =>
  tournament.matches.length > 0 &&
  tournament.matches.every((match) => match.status === DONE) &&
  settle(tournament).length === tournament.matches.length

// Sorts by compare, then by seed, and gives teams that are equal on compare the same place (competition ranking)
const rankBy = <T extends { row: TournamentStandingRow }>(
  tournament: EngineTournament,
  entries: T[],
  compare: (a: T, b: T) => number,
): TournamentStandingRow[] => {
  const sorted = [...entries].sort(
    (a, b) =>
      compare(a, b) ||
      seedOf(tournament, a.row.teamId) - seedOf(tournament, b.row.teamId),
  )
  const places: number[] = []

  sorted.forEach((entry, index) => {
    places.push(
      index > 0 && compare(sorted[index - 1], entry) === 0
        ? places[index - 1]
        : index + 1,
    )
  })

  return sorted.map((entry, index) => ({ ...entry.row, place: places[index] }))
}

const emptyRow = (teamId: number): TournamentStandingRow => ({
  teamId,
  place: null,
  played: 0,
  wins: 0,
  draws: 0,
  losses: 0,
  scoreFor: 0,
  scoreAgainst: 0,
  points: null,
  roundValues: null,
})

// Free for all: the points of a round, summed over the heats of the team in that round (one), null until a heat of
// the round is done. Rank points are decided by the points, then by how often a team got the 1st place, the 2nd, …
const computeFfaStandings = (
  tournament: EngineTournament,
): TournamentStandingRow[] => {
  const { settings, mode } = tournament
  const isRankPoints = mode === TournamentMode.FFA_RANK_POINTS
  const rounds = Math.max(0, ...tournament.matches.map((match) => match.round))
  const biggestMatch = Math.max(
    0,
    ...tournament.matches.map((match) => match.teams.length),
  )
  const played = playedMatches(tournament)

  const entries = tournament.teams.map((team) => {
    const row = emptyRow(team.id)
    const roundValues: (number | null)[] = new Array<number | null>(
      rounds,
    ).fill(null)
    // How often the team got the 1st, 2nd, … place of a match
    const rankCounts: number[] = new Array<number>(biggestMatch).fill(0)

    for (const match of played) {
      const entry = match.teams.find(
        (candidate) => candidate.teamId === team.id,
      )

      // A done match ranks all its teams, and the best rank is 1
      if (!entry?.rank) {
        continue
      }

      const { rank } = entry
      const value = isRankPoints
        ? (settings.pointsPerRank[rank - 1] ?? 0)
        : (entry.score ?? 0)

      roundValues[match.round - 1] = (roundValues[match.round - 1] ?? 0) + value
      rankCounts[rank - 1] += 1
      row.played += 1
      row.scoreFor += entry.score ?? 0

      if (rank === 1) {
        row.wins += 1
      } else {
        row.losses += 1
      }
    }

    const points = roundValues.reduce<number>(
      (sum, value) => sum + (value ?? 0),
      0,
    )

    return { row: { ...row, points, roundValues }, rankCounts }
  })

  return rankBy(tournament, entries, (a, b) => {
    const byPoints = (b.row.points ?? 0) - (a.row.points ?? 0)

    if (byPoints !== 0 || !isRankPoints) {
      return byPoints
    }

    for (let rank = 0; rank < biggestMatch; rank += 1) {
      if (a.rankCounts[rank] !== b.rankCounts[rank]) {
        return b.rankCounts[rank] - a.rankCounts[rank]
      }
    }

    return 0
  })
}

// What a team got out of the matches it played. A team wins when its rank is among the ones that move on (1 in a group),
// a shared 1st place in a group is a draw. Scores count in 1v1 matches only.
const tallyOf = (
  matches: EngineMatch[],
  settings: ResolvedTournamentSettings,
  teamId: number,
): TournamentStandingRow => {
  const row = emptyRow(teamId)

  for (const match of matches) {
    const team = match.teams.find((entry) => entry.teamId === teamId)

    if (!team) {
      continue
    }

    const others = match.teams.filter((entry) => entry !== team)

    row.played += 1

    if (team.rank === null || team.rank > advanceCount(match.stage, settings)) {
      row.losses += 1
    } else if (
      match.stage === TournamentMatchStage.GROUP &&
      others.some((other) => other.rank === 1)
    ) {
      row.draws += 1
    } else {
      row.wins += 1
    }

    if (match.teams.length === 2) {
      row.scoreFor += team.score ?? 0
      row.scoreAgainst += others[0].score ?? 0
    }
  }

  return row
}

// Where a team left the tournament, the larger the earlier: a final gives placeFrom + rank - 1, losing a match that
// feeds no match for the loser gives the shared placeFrom of that match. A team can leave more than once, the main
// bracket's loser plays on in a placement bracket, so its last exit, the largest, counts.
const exitValues = (
  matches: EngineMatch[],
  settings: ResolvedTournamentSettings,
): Map<number, number> => {
  const exits = new Map<number, number>()

  for (const match of matches) {
    if (
      match.status !== DONE ||
      match.placeFrom === null ||
      !isEliminationStage(match.stage)
    ) {
      continue
    }

    const advancing = advanceCount(match.stage, settings)

    for (const team of match.teams) {
      let exit: number | null = null

      if (team.rank === null) {
        continue
      }

      if (match.nextKey === null) {
        exit = match.placeFrom + team.rank - 1
      } else if (team.rank > advancing && match.loserNextKey === null) {
        exit = match.placeFrom
      }

      if (exit !== null) {
        exits.set(team.teamId, Math.max(exits.get(team.teamId) ?? exit, exit))
      }
    }
  }

  return exits
}

// Competition ranking of the values: a team's place is 1 + the number of teams with a smaller value, so a place nobody
// can take (a bye) leaves no gap
const placesOf = (values: Map<number, number>): Map<number, number> =>
  new Map(
    [...values].map(([teamId, value]) => [
      teamId,
      1 + [...values.values()].filter((other) => other < value).length,
    ]),
  )

// The playoff teams by their exit from the playoffs, then the others by their place in their group: all group thirds
// share the next place, and so on. The groups are read from the current matches only, a corrected group result draws
// the playoffs again.
const groupsPlayoffsPlaces = (
  tournament: EngineTournament,
): Map<number, number> => {
  const places = placesOf(
    exitValues(
      tournament.matches.filter(
        (match) =>
          match.stage === TournamentMatchStage.PLAYOFFS ||
          match.stage === TournamentMatchStage.THIRD_PLACE,
      ),
      tournament.settings,
    ),
  )
  const groups = [
    ...new Set(
      tournament.matches
        .filter((match) => match.stage === TournamentMatchStage.GROUP)
        .map((match) => match.group),
    ),
  ].filter((group) => group !== null)
  const groupPlaces = new Map<number, number>()

  for (const group of groups) {
    for (const row of computeGroupStandings(tournament, group)) {
      if (!places.has(row.teamId)) {
        groupPlaces.set(row.teamId, row.place!)
      }
    }
  }

  const firstOther = places.size + 1

  for (const [teamId, place] of placesOf(groupPlaces)) {
    places.set(teamId, firstOther + place - 1)
  }

  return places
}

// The elimination modes and groups + playoffs: no points, and places only once the tournament is finished
const computeKnockoutStandings = (
  tournament: EngineTournament,
): TournamentStandingRow[] => {
  const matches = playedMatches(tournament)
  const places = !isTournamentFinished(tournament)
    ? new Map<number, number>()
    : tournament.mode === TournamentMode.GROUPS_PLAYOFFS
      ? groupsPlayoffsPlaces(tournament)
      : placesOf(exitValues(tournament.matches, tournament.settings))

  return tournament.teams
    .map((team) => ({
      ...tallyOf(matches, tournament.settings, team.id),
      place: places.get(team.id) ?? null,
    }))
    .sort(
      (a, b) =>
        (a.place ?? Number.MAX_SAFE_INTEGER) -
          (b.place ?? Number.MAX_SAFE_INTEGER) ||
        b.wins - a.wins ||
        seedOf(tournament, a.teamId) - seedOf(tournament, b.teamId),
    )
}

// The standings of the tournament, best first. Computed from the current matches whenever they are read, never stored.
export const computeStandings = (
  tournament: EngineTournament,
): TournamentStandingRow[] => {
  switch (tournament.mode) {
    case TournamentMode.ROUND_ROBIN:
      return computeLeagueTable(
        tournament,
        tournament.matches,
        tournament.teams.map((team) => team.id),
      )

    case TournamentMode.FFA_RANK_POINTS:
    case TournamentMode.FFA_SCORE:
      return computeFfaStandings(tournament)

    case TournamentMode.SINGLE_ELIMINATION:
    case TournamentMode.PLACEMENT_ELIMINATION:
    case TournamentMode.DOUBLE_ELIMINATION:
    case TournamentMode.GROUPS_PLAYOFFS:
      return computeKnockoutStandings(tournament)
  }
}

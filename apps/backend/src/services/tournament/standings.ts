import {
  TournamentMatchStage,
  TournamentMatchStatus,
  TournamentMode,
  TournamentTeamStatus,
} from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import type { ResolvedTournamentSettings } from '@repo/shared/src/api/gaming/tournaments/tournamentSettings'
import type { TournamentStandingRow } from '@repo/shared/src/api/gaming/tournaments/tournamentStanding.schema'
import {
  computeGroupStandings,
  computeLeagueTable,
  rankTeams,
  seedOf,
} from './leagueTable'
import { advanceCount, isEliminationStage } from './matchKey'
import { settle } from './settle'
import { swissTable } from './swissTable'
import type { EngineMatch, EngineTournament } from './types'

export {
  swissStandings,
  type SwissSource,
  type SwissStanding,
} from './swissTable'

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

    return { teamId: team.id, row: { ...row, points, roundValues }, rankCounts }
  })

  return rankTeams(tournament, entries, (a, b) => {
    const byPoints = b.row.points - a.row.points

    if (byPoints !== 0 || !isRankPoints) {
      return byPoints
    }

    for (let rank = 0; rank < biggestMatch; rank += 1) {
      if (a.rankCounts[rank] !== b.rankCounts[rank]) {
        return b.rankCounts[rank] - a.rankCounts[rank]
      }
    }

    return 0
  }).map(({ row, place }) => ({ ...row, place }))
}

// What a team got out of the matches it played. A team wins when its rank is among the ones that move on, in a final
// and in a group only the 1st place wins, and a shared 1st place in a group is a draw. Scores count in 1v1 matches
// only.
const knockoutTally = (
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

    const advancing =
      match.nextKey === null ? 1 : advanceCount(match.stage, settings)

    row.played += 1

    if (team.rank === null || team.rank > advancing) {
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
      if (!places.has(row.teamId) && row.place !== null) {
        groupPlaces.set(row.teamId, row.place)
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
      ...knockoutTally(matches, tournament.settings, team.id),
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

// The Swiss table, and once a tournament with a top cut is finished, the top cut's teams first by their exit from it,
// then the others in the order of the table. Every place is decided, like the table's own.
const computeSwissStandings = (
  tournament: EngineTournament,
): TournamentStandingRow[] => {
  const rows = swissTable({
    teams: tournament.teams.map((team) => ({
      ...team,
      status: team.isWithdrawn
        ? TournamentTeamStatus.WITHDRAWN
        : TournamentTeamStatus.PLAYING,
    })),
    matches: tournament.matches,
  }).map((entry) => entry.row)
  const isTopCutDone =
    tournament.matches.some(
      (match) => match.stage === TournamentMatchStage.PLAYOFFS,
    ) && isTournamentFinished(tournament)

  if (!isTopCutDone) {
    return rows
  }

  const places = placesOf(
    exitValues(
      tournament.matches.filter(
        (match) => match.stage === TournamentMatchStage.PLAYOFFS,
      ),
      tournament.settings,
    ),
  )
  // The losers of a round of the top cut are told apart by the Swiss table, as the rows are in its order and the sort
  // keeps it
  const cut = rows
    .flatMap((row) => {
      const exit = places.get(row.teamId)

      return exit === undefined ? [] : [{ row, exit }]
    })
    .sort((a, b) => a.exit - b.exit)
    .map(({ row }, index) => ({ ...row, place: index + 1 }))
  const others = rows
    .filter((row) => !places.has(row.teamId))
    .map((row, index) => ({ ...row, place: cut.length + 1 + index }))

  return [...cut, ...others]
}

// Round robin, FFA and Swiss rank from the first result on, before it nobody is ahead of anybody. A bye is done from
// the start and is no result.
const withPlacesFromFirstResult = (
  tournament: EngineTournament,
  rows: TournamentStandingRow[],
): TournamentStandingRow[] =>
  playedMatches(tournament).length > 0
    ? rows
    : rows.map((row) => ({ ...row, place: null }))

// The standings of the tournament, best first. Computed from the current matches whenever they are read, never stored.
export const computeStandings = (
  tournament: EngineTournament,
): TournamentStandingRow[] => {
  switch (tournament.mode) {
    case TournamentMode.ROUND_ROBIN:
      return withPlacesFromFirstResult(
        tournament,
        computeLeagueTable(
          tournament,
          tournament.matches,
          tournament.teams.map((team) => team.id),
        ),
      )

    case TournamentMode.FFA_RANK_POINTS:
    case TournamentMode.FFA_SCORE:
      return withPlacesFromFirstResult(
        tournament,
        computeFfaStandings(tournament),
      )

    case TournamentMode.SWISS:
      return withPlacesFromFirstResult(
        tournament,
        computeSwissStandings(tournament),
      )

    case TournamentMode.SINGLE_ELIMINATION:
    case TournamentMode.PLACEMENT_ELIMINATION:
    case TournamentMode.DOUBLE_ELIMINATION:
    case TournamentMode.GROUPS_PLAYOFFS:
      return computeKnockoutStandings(tournament)
  }
}

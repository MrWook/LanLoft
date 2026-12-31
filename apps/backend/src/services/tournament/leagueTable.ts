import {
  TournamentMatchStage,
  TournamentMatchStatus,
} from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import type { TournamentStandingRow } from '@repo/shared/src/api/gaming/tournaments/tournamentStanding.schema'
import type { EngineMatch, EngineTournament } from './types'

type Tally = Omit<TournamentStandingRow, 'place' | 'roundValues'> & {
  points: number
}

// The seed of a team, teams without one after all others
export const seedOf = (tournament: EngineTournament, teamId: number): number =>
  tournament.teams.find((team) => team.id === teamId)?.seed ??
  Number.MAX_SAFE_INTEGER

// Sorts the teams by compare, then by seed, and gives the ones equal on compare the same place (competition ranking:
// 1, 2, 2, 4)
export const rankTeams = <T extends { teamId: number }>(
  tournament: EngineTournament,
  entries: T[],
  compare: (a: T, b: T) => number,
): (T & { place: number })[] => {
  const sorted = [...entries].sort(
    (a, b) =>
      compare(a, b) ||
      seedOf(tournament, a.teamId) - seedOf(tournament, b.teamId),
  )
  const places: number[] = []

  sorted.forEach((entry, index) => {
    places.push(
      index > 0 && compare(sorted[index - 1], entry) === 0
        ? places[index - 1]
        : index + 1,
    )
  })

  return sorted.map((entry, index) => ({ ...entry, place: places[index] }))
}

// What a team got out of the matches: rank 1 alone is a win, rank 1 shared a draw, anything else a loss
const tallyOf = (
  tournament: EngineTournament,
  matches: EngineMatch[],
  teamId: number,
): Tally => {
  const { pointsWin, pointsDraw, pointsLoss } = tournament.settings
  const tally = {
    teamId,
    played: 0,
    wins: 0,
    draws: 0,
    losses: 0,
    scoreFor: 0,
    scoreAgainst: 0,
  }

  for (const match of matches) {
    const team = match.teams.find((entry) => entry.teamId === teamId)

    if (!team) {
      continue
    }

    const others = match.teams.filter((entry) => entry !== team)

    tally.played += 1
    tally.scoreFor += team.score ?? 0
    tally.scoreAgainst += others.reduce(
      (sum, other) => sum + (other.score ?? 0),
      0,
    )

    if (team.rank !== 1) {
      tally.losses += 1
    } else if (others.some((other) => other.rank === 1)) {
      tally.draws += 1
    } else {
      tally.wins += 1
    }
  }

  return {
    ...tally,
    points:
      tally.wins * pointsWin +
      tally.draws * pointsDraw +
      tally.losses * pointsLoss,
  }
}

// Points, then score difference, then scores
const compareTally = (a: Tally, b: Tally): number =>
  b.points - a.points ||
  b.scoreFor - b.scoreAgainst - (a.scoreFor - a.scoreAgainst) ||
  b.scoreFor - a.scoreFor

// The table of the done matches: points, score difference, scores, then the points of the matches among the teams
// equal on these, then seed. Teams equal on all but seed share their place (1, 2, 2, 4).
export const computeLeagueTable = (
  tournament: EngineTournament,
  matches: EngineMatch[],
  teamIds: number[],
): TournamentStandingRow[] => {
  const done = matches.filter(
    (match) => match.status === TournamentMatchStatus.DONE,
  )
  const tallies = teamIds.map((teamId) => tallyOf(tournament, done, teamId))
  const headToHead = new Map<number, number>()

  for (const tally of tallies) {
    const tied = tallies.filter((other) => compareTally(tally, other) === 0)

    if (tied.length > 1) {
      const tiedIds = tied.map((other) => other.teamId)
      const mutual = done.filter((match) =>
        match.teams.every((team) => tiedIds.includes(team.teamId)),
      )

      headToHead.set(
        tally.teamId,
        tallyOf(tournament, mutual, tally.teamId).points,
      )
    }
  }

  const compare = (a: Tally, b: Tally) =>
    compareTally(a, b) ||
    (headToHead.get(b.teamId) ?? 0) - (headToHead.get(a.teamId) ?? 0)

  return rankTeams(tournament, tallies, compare).map((tally) => ({
    ...tally,
    roundValues: null,
  }))
}

// The table of one group of the group stage
export const computeGroupStandings = (
  tournament: EngineTournament,
  group: number,
): TournamentStandingRow[] => {
  const matches = tournament.matches.filter(
    (match) =>
      match.stage === TournamentMatchStage.GROUP && match.group === group,
  )
  const teamIds = [
    ...new Set(
      matches.flatMap((match) => match.teams.map((team) => team.teamId)),
    ),
  ]

  return computeLeagueTable(tournament, matches, teamIds)
}

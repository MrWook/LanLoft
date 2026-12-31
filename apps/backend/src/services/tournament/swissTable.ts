import {
  TournamentMatchStage,
  TournamentMatchStatus,
  TournamentTeamStatus,
} from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import type { TournamentStandingRow } from '@repo/shared/src/api/gaming/tournaments/tournamentStanding.schema'
import type { EngineMatch, EngineMatchTeam, StateTeam } from './types'

// The Swiss table lives apart from the other standings, as settle draws the next round and the top cut from it, and
// the standings read settle in turn

const { DONE } = TournamentMatchStatus

// What the Swiss table reads: the teams with their status, as a withdrawn team is no longer drawn, and the matches
export interface SwissSource {
  teams: readonly Pick<StateTeam, 'id' | 'status' | 'seed'>[]
  matches: readonly EngineMatch[]
}

export interface SwissStanding {
  teamId: number
  points: number
  // The points of the opponents
  buchholz: number
  // The points of the opponents without the best and the worst one
  medianBuchholz: number
  // The points of the beaten opponents, plus half of the ones of a draw
  sonnebornBerger: number
  // 1 is the best, a tie on every tiebreak is decided by the seed
  rank: number
}

// A team's Swiss result in halves: 2 for a win, 1 for a draw (a shared 1st place), 0 for a loss
const swissHalves = (
  team: EngineMatchTeam,
  others: readonly EngineMatchTeam[],
): number => {
  if (team.rank !== 1) {
    return 0
  }

  return others.some((other) => other.rank === 1) ? 1 : 2
}

interface SwissTally {
  teamId: number
  seed: number
  // In halves, so a draw needs no fractions
  halves: number
  // The opponent and the halves the team got against it, a bye and a missed round have none
  results: { opponentId: number; halves: number }[]
  row: TournamentStandingRow
}

const tallySwiss = (
  source: SwissSource,
  team: SwissSource['teams'][number],
  lastRound: number,
): SwissTally => {
  const row: TournamentStandingRow = {
    teamId: team.id,
    place: null,
    played: 0,
    wins: 0,
    draws: 0,
    losses: 0,
    scoreFor: 0,
    scoreAgainst: 0,
    points: null,
    roundValues: null,
  }
  const roundValues = new Array<number | null>(lastRound).fill(null)
  const tally: SwissTally = {
    teamId: team.id,
    seed: team.seed ?? Number.MAX_SAFE_INTEGER,
    halves: 0,
    results: [],
    row,
  }
  const ownMatches = source.matches.filter(
    (match) =>
      match.stage === TournamentMatchStage.ROUND &&
      match.teams.some((entry) => entry.teamId === team.id),
  )

  for (const match of ownMatches) {
    const entry = match.teams.find((candidate) => candidate.teamId === team.id)
    const others = match.teams.filter((candidate) => candidate !== entry)

    if (match.status !== DONE || !entry) {
      continue
    }

    // A bye is won without an opponent, but counts as neither played nor won
    if (match.isBye) {
      tally.halves += 2
      roundValues[match.round - 1] = 1
      continue
    }

    const halves = swissHalves(entry, others)

    tally.halves += halves
    roundValues[match.round - 1] = halves / 2
    tally.results.push(
      ...others.map((other) => ({ opponentId: other.teamId, halves })),
    )
    row.played += 1
    row.wins += halves === 2 ? 1 : 0
    row.draws += halves === 1 ? 1 : 0
    row.losses += halves === 0 ? 1 : 0
    row.scoreFor += entry.score ?? 0
    row.scoreAgainst += others.reduce(
      (sum, other) => sum + (other.score ?? 0),
      0,
    )
  }

  // A withdrawn team loses the rounds it is no longer drawn for, without an opponent whose Buchholz it would add to
  if (team.status === TournamentTeamStatus.WITHDRAWN) {
    for (let round = 1; round <= lastRound; round += 1) {
      if (!ownMatches.some((match) => match.round === round)) {
        roundValues[round - 1] = 0
        row.played += 1
        row.losses += 1
      }
    }
  }

  row.points = tally.halves / 2
  row.roundValues = roundValues

  return tally
}

// The Buchholz without the best and the worst opponent. With fewer than three opponents nothing would be left, so it
// stays the Buchholz.
const medianOf = (opponentHalves: readonly number[]) => {
  const sorted = [...opponentHalves].sort((a, b) => a - b)
  const counted = sorted.length >= 3 ? sorted.slice(1, -1) : sorted

  return counted.reduce((sum, halves) => sum + halves, 0)
}

export const swissTable = (
  source: SwissSource,
): (SwissStanding & { row: TournamentStandingRow })[] => {
  const lastRound = Math.max(
    0,
    ...source.matches
      .filter((match) => match.stage === TournamentMatchStage.ROUND)
      .map((match) => match.round),
  )
  const tallies = source.teams.map((team) =>
    tallySwiss(source, team, lastRound),
  )
  const halvesOf = new Map(tallies.map((tally) => [tally.teamId, tally.halves]))

  // All in halves, Sonneborn-Berger in quarters (halves of the result times halves of the opponent)
  const entries = tallies.map((tally) => {
    const opponentHalves = tally.results.map(
      (result) => halvesOf.get(result.opponentId) ?? 0,
    )

    return {
      tally,
      buchholz: opponentHalves.reduce((sum, halves) => sum + halves, 0),
      medianBuchholz: medianOf(opponentHalves),
      sonnebornBerger: tally.results.reduce(
        (sum, result) =>
          sum + result.halves * (halvesOf.get(result.opponentId) ?? 0),
        0,
      ),
    }
  })

  return entries
    .sort(
      (a, b) =>
        b.tally.halves - a.tally.halves ||
        b.buchholz - a.buchholz ||
        b.medianBuchholz - a.medianBuchholz ||
        b.sonnebornBerger - a.sonnebornBerger ||
        a.tally.seed - b.tally.seed ||
        a.tally.teamId - b.tally.teamId,
    )
    .map((entry, index) => {
      const tiebreaks = {
        buchholz: entry.buchholz / 2,
        medianBuchholz: entry.medianBuchholz / 2,
        sonnebornBerger: entry.sonnebornBerger / 4,
      }

      return {
        teamId: entry.tally.teamId,
        points: entry.tally.halves / 2,
        ...tiebreaks,
        rank: index + 1,
        row: { ...entry.tally.row, place: index + 1, tiebreaks },
      }
    })
}

// The Swiss table, best first: points (a win 1, a draw ½, a bye a win), then Buchholz, median Buchholz,
// Sonneborn-Berger and the seed. Only the Swiss rounds count, not the top cut after them.
export const swissStandings = (source: SwissSource): SwissStanding[] =>
  swissTable(source).map(({ row: _row, ...standing }) => standing)

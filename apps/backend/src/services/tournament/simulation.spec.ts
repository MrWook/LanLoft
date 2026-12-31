import { describe, expect, it } from 'vitest'
import {
  TournamentMatchStage,
  TournamentMatchStatus,
  TournamentMode,
  TournamentResultKind,
} from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import {
  getResultKind,
  resolveTournamentSettings,
  type TournamentSettings,
} from '@repo/shared/src/api/gaming/tournaments/tournamentSettings'
import { playOut, tournamentOf } from '~/tests/tournament/engine'
import { checkStart } from './generateMatches'
import { isEliminationStage } from './matchKey'
import { applyResult, normalizeResult } from './results'
import { computeStandings, isTournamentFinished } from './standings'
import type { EngineMatch, EngineTournament, ResultInput } from './types'

const {
  SINGLE_ELIMINATION,
  PLACEMENT_ELIMINATION,
  DOUBLE_ELIMINATION,
  GROUPS_PLAYOFFS,
  FFA_RANK_POINTS,
  FFA_SCORE,
  ROUND_ROBIN,
} = TournamentMode

// A seeded pseudo-random generator (mulberry32) so a failing run can be repeated
const mulberry32 = (seed: number) => {
  let state = seed

  return () => {
    state = (state + 0x6d2b79f5) | 0

    let mixed = Math.imul(state ^ (state >>> 15), 1 | state)

    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed

    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296
  }
}

// A random result the match accepts: a score without a draw where draws are refused, a shuffled order of ranks, an
// in-game score
const randomInput = (
  tournament: EngineTournament,
  match: EngineMatch,
  random: () => number,
): ResultInput[] => {
  const integer = (min: number, max: number) =>
    min + Math.floor(random() * (max - min + 1))
  const teamIds = match.teams.map((team) => team.teamId)

  switch (getResultKind(tournament.mode, tournament.settings)) {
    case TournamentResultKind.SCORE: {
      const scores = teamIds.map(() => integer(0, 3))

      if (isEliminationStage(match.stage) && scores[0] === scores[1]) {
        scores[0] += 1
      }

      return teamIds.map((teamId, index) => ({
        teamId,
        score: scores[index],
        rank: null,
      }))
    }

    case TournamentResultKind.RANK:
    case TournamentResultKind.RANK_POINTS: {
      const ranks = teamIds.map((_, index) => index + 1)

      for (let index = ranks.length - 1; index > 0; index -= 1) {
        const other = integer(0, index)

        ;[ranks[index], ranks[other]] = [ranks[other], ranks[index]]
      }

      return teamIds.map((teamId, index) => ({
        teamId,
        score: null,
        rank: ranks[index],
      }))
    }

    case TournamentResultKind.IN_GAME_SCORE:
      return teamIds.map((teamId) => ({
        teamId,
        score: integer(-10, 10),
        rank: null,
      }))
  }
}

// Plays any ready match, one picked at random each time, with a random result
const playRandomly = (
  tournament: EngineTournament,
  seed: number,
): EngineTournament => {
  const random = mulberry32(seed)

  return playOut(tournament, (current, ready) => {
    const match = ready[Math.floor(random() * ready.length)]
    const result = normalizeResult(
      current,
      match,
      randomInput(current, match, random),
    )

    return {
      ...current,
      matches: applyResult(current, match.key, result),
    }
  })
}

interface Scenario {
  name: string
  mode: TournamentMode
  settings: TournamentSettings
}

const scenarios: Scenario[] = [
  // A Swiss tournament has only round 1 until settle draws the next rounds, so it can't be played to the end yet
  ...Object.values(TournamentMode)
    .filter((mode) => mode !== TournamentMode.SWISS)
    .map((mode) => ({
      name: `${mode} with default settings`,
      mode,
      settings: {},
    })),
  {
    name: 'single elimination, 4 teams per match, 2 advance',
    mode: SINGLE_ELIMINATION,
    settings: { matchSize: 4, advancePerMatch: 2 },
  },
  {
    name: 'single elimination with a third place match',
    mode: SINGLE_ELIMINATION,
    settings: { thirdPlaceMatch: true },
  },
  {
    name: 'placement elimination, 3 teams per match, 1 advances',
    mode: PLACEMENT_ELIMINATION,
    settings: { matchSize: 3, advancePerMatch: 1 },
  },
  {
    name: 'groups + playoffs, 2 groups',
    mode: GROUPS_PLAYOFFS,
    settings: { groupCount: 2, advancePerGroup: 2 },
  },
  {
    name: 'groups + playoffs, 3 groups, a third place match',
    mode: GROUPS_PLAYOFFS,
    settings: { groupCount: 3, advancePerGroup: 2, thirdPlaceMatch: true },
  },
  {
    name: 'groups + playoffs, 4 groups, 1 advances, a third place match',
    mode: GROUPS_PLAYOFFS,
    settings: { groupCount: 4, advancePerGroup: 1, thirdPlaceMatch: true },
  },
  {
    name: 'FFA rank points in heats of 3',
    mode: FFA_RANK_POINTS,
    settings: { matchSize: 3 },
  },
  {
    name: 'FFA rank points, 2 rounds',
    mode: FFA_RANK_POINTS,
    settings: { rounds: 2 },
  },
  {
    name: 'FFA in-game score in heats of 4',
    mode: FFA_SCORE,
    settings: { matchSize: 4 },
  },
]

const TEAM_COUNTS = Array.from({ length: 16 }, (_, index) => index + 2)
const RUNS_PER_COUNT = 20

const ELIMINATION_MODES = [
  SINGLE_ELIMINATION,
  PLACEMENT_ELIMINATION,
  DOUBLE_ELIMINATION,
  GROUPS_PLAYOFFS,
]
const FFA_MODES = [FFA_RANK_POINTS, FFA_SCORE]

// The rank-1 team of the one final that decides the 1st place
const championOf = (tournament: EngineTournament): number => {
  const finals = tournament.matches.filter(
    (match) =>
      match.status === TournamentMatchStatus.DONE &&
      match.nextKey === null &&
      match.placeFrom === 1 &&
      [
        TournamentMatchStage.BRACKET,
        TournamentMatchStage.GRAND_FINAL,
        TournamentMatchStage.PLAYOFFS,
      ].includes(match.stage),
  )

  expect(finals).toHaveLength(1)

  return finals[0].teams.find((team) => team.rank === 1)!.teamId
}

// What a finished tournament has to look like, whoever won what
const expectConsistentStandings = (finished: EngineTournament) => {
  const { mode, settings } = finished
  const teamCount = finished.teams.length
  const rows = computeStandings(finished)
  const places = rows.map((row) => row.place)
  const played = finished.matches.filter(
    (match) => match.status === TournamentMatchStatus.DONE && !match.isBye,
  )

  expect(isTournamentFinished(finished)).toBe(true)
  expect(
    finished.matches.filter(
      (match) => match.status === TournamentMatchStatus.PENDING,
    ),
  ).toEqual([])
  expect(rows.map((row) => row.teamId).sort((a, b) => a - b)).toEqual(
    finished.teams.map((team) => team.id),
  )
  expect(places.every((place) => place !== null)).toBe(true)

  const taken = places as number[]

  expect(Math.min(...taken)).toBe(1)
  expect(taken).toEqual([...taken].sort((a, b) => a - b))

  // A place taken by k teams is followed by place + k
  const distinct = [...new Set(taken)]

  distinct.forEach((place, index) => {
    const count = taken.filter((other) => other === place).length

    expect(distinct[index + 1] ?? teamCount + 1).toBe(place + count)
  })

  for (const row of rows) {
    expect(row.wins + row.draws + row.losses).toBe(row.played)
  }

  expect(rows.reduce((sum, row) => sum + row.played, 0)).toBe(
    played.reduce((sum, match) => sum + match.teams.length, 0),
  )

  if (ELIMINATION_MODES.includes(mode)) {
    expect(taken.filter((place) => place === 1)).toHaveLength(1)
    expect(taken.filter((place) => place === 2)).toHaveLength(1)
    expect(rows[0].teamId).toBe(championOf(finished))
  }

  // Every team but the champion leaves after its second loss. The losers bracket's champion that wins the grand final
  // gives the winners bracket's its first loss, so a second grand final has to follow.
  if (mode === DOUBLE_ELIMINATION) {
    const champion = championOf(finished)

    for (const row of rows) {
      if (row.teamId === champion) {
        expect(row.losses).toBeLessThanOrEqual(1)
      } else {
        expect(row.losses).toBe(2)
      }
    }
  }

  // Every place 1 to n is taken, each once: every team ends in a final of a placement bracket
  if (mode === PLACEMENT_ELIMINATION) {
    expect(taken).toEqual(Array.from({ length: teamCount }, (_, i) => i + 1))
  }

  if (mode === ROUND_ROBIN) {
    const best = Math.max(...rows.map((row) => row.points ?? 0))

    expect(rows.every((row) => row.played === teamCount - 1)).toBe(true)
    expect(
      rows.filter((row) => row.place === 1).map((row) => row.points),
    ).toEqual(rows.filter((row) => row.place === 1).map(() => best))
  }

  if (FFA_MODES.includes(mode)) {
    const best = Math.max(...rows.map((row) => row.points ?? 0))
    const given = played
      .flatMap((match) => match.teams)
      .reduce(
        (sum, team) =>
          sum +
          (mode === FFA_RANK_POINTS
            ? (settings.pointsPerRank[team.rank! - 1] ?? 0)
            : (team.score ?? 0)),
        0,
      )

    expect(rows.reduce((sum, row) => sum + (row.points ?? 0), 0)).toBe(given)
    expect(
      rows.filter((row) => row.place === 1).map((row) => row.points),
    ).toEqual(rows.filter((row) => row.place === 1).map(() => best))
  }
}

describe('tournament simulation', () => {
  for (const { name, mode, settings } of scenarios) {
    describe(name, () => {
      const resolved = resolveTournamentSettings(mode, settings)
      const startable = TEAM_COUNTS.filter(
        (teamCount) => checkStart(mode, resolved, teamCount) === null,
      )
      // The seed is in the title, so a failing run can be repeated
      const runs = startable.flatMap((teamCount) =>
        Array.from({ length: RUNS_PER_COUNT }, (_, run): [number, number] => [
          teamCount,
          teamCount * 1000 + run,
        ]),
      )

      it('can start with some team count', () => {
        expect(startable.length).toBeGreaterThan(0)
      })

      it.each(runs)(
        'plays %i teams to the end (seed %i)',
        (teamCount, seed) => {
          expectConsistentStandings(
            playRandomly(tournamentOf(mode, teamCount, settings), seed),
          )
        },
      )
    })
  }
})

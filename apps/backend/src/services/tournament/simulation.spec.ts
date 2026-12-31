import { describe, expect, it } from 'vitest'
import {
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

const { SINGLE_ELIMINATION, PLACEMENT_ELIMINATION, GROUPS_PLAYOFFS } =
  TournamentMode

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
  ...Object.values(TournamentMode).map((mode) => ({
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
    name: 'FFA rank points in heats of 3',
    mode: TournamentMode.FFA_RANK_POINTS,
    settings: { matchSize: 3 },
  },
]

const TEAM_COUNTS = Array.from({ length: 16 }, (_, index) => index + 2)
const RUNS_PER_COUNT = 3

describe('tournament simulation', () => {
  for (const { name, mode, settings } of scenarios) {
    describe(name, () => {
      const resolved = resolveTournamentSettings(mode, settings)
      const startable = TEAM_COUNTS.filter(
        (teamCount) => checkStart(mode, resolved, teamCount) === null,
      )

      it.each(startable)('plays %i teams to the end', (teamCount) => {
        for (let run = 0; run < RUNS_PER_COUNT; run += 1) {
          const finished = playRandomly(
            tournamentOf(mode, teamCount, settings),
            teamCount * 100 + run,
          )
          const rows = computeStandings(finished)
          const places = rows.map((row) => row.place)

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
          expect(Math.min(...(places as number[]))).toBe(1)

          // A place taken by k teams is followed by place + k
          const taken = [...new Set(places as number[])].sort((a, b) => a - b)

          taken.forEach((place, index) => {
            const count = places.filter((other) => other === place).length

            expect(taken[index + 1] ?? teamCount + 1).toBe(place + count)
          })

          // Every team ends in a final of a placement bracket, so nobody shares a place
          if (mode === PLACEMENT_ELIMINATION) {
            expect(places).toEqual(
              Array.from({ length: teamCount }, (_, index) => index + 1),
            )
          }
        }
      })
    })
  }
})

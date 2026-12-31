import { describe, expect, it } from 'vitest'
import {
  TOURNAMENT_SCORE_LIMIT,
  TournamentMatchStage,
  TournamentMatchStatus,
  TournamentMode,
} from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import {
  resolveTournamentSettings,
  type TournamentSettings,
} from '@repo/shared/src/api/gaming/tournaments/tournamentSettings'
import { ErrorCodes } from '../../fastify/errors/customErrors'
import { generateMatches } from './generateMatches'
import { newMatchKey } from './matchKey'
import { applyResult, normalizeResult } from './results'
import TournamentError from './TournamentError'
import type { EngineMatch, EngineTournament, ResultInput } from './types'

const { BRACKET, LOSERS, PLACEMENT, GROUP, PLAYOFFS } = TournamentMatchStage
const { PENDING, READY, REPORTED, DONE } = TournamentMatchStatus

// Team id = 100 + seed, so seed 1 is id 101
const tournamentOf = (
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

const find = (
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

const teamsBySlot = (match: EngineMatch) =>
  [...match.teams].sort((a, b) => a.slot - b.slot).map((team) => team.teamId)

// Applies the ranks given in slot order
const play = (
  tournament: EngineTournament,
  match: EngineMatch,
  ranks: number[],
): EngineTournament => {
  const current = tournament.matches.find(
    (candidate) => candidate.key === match.key,
  )!
  const result = [...current.teams]
    .sort((a, b) => a.slot - b.slot)
    .map((team, index) => ({
      teamId: team.teamId,
      score: null,
      rank: ranks[index],
    }))

  return { ...tournament, matches: applyResult(tournament, match.key, result) }
}

// The better seed (the lower id) wins
const playBySeed = (tournament: EngineTournament, match: EngineMatch) => {
  const teams = teamsBySlot(match)

  return play(
    tournament,
    match,
    teams.map((teamId) => teams.filter((other) => other < teamId).length + 1),
  )
}

const errorOf = (action: () => unknown): ErrorCodes | undefined => {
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

const input = (
  ...entries: [number, number | null, number | null][]
): ResultInput[] =>
  entries.map(([teamId, score, rank]) => ({ teamId, score, rank }))

describe('normalizeResult', () => {
  describe('score', () => {
    const tournament = tournamentOf(TournamentMode.SINGLE_ELIMINATION, 2)
    const [match] = tournament.matches

    it('ranks the higher score first and ignores the given ranks', () => {
      expect(
        normalizeResult(tournament, match, input([101, 16, 2], [102, 12, 1])),
      ).toEqual([
        { teamId: 101, score: 16, rank: 1 },
        { teamId: 102, score: 12, rank: 2 },
      ])
    })

    it('refuses a draw in an elimination match', () => {
      expect(
        errorOf(() =>
          normalizeResult(tournament, match, input([101, 5, 1], [102, 5, 1])),
        ),
      ).toBe(ErrorCodes.tournamentResultInvalid)
    })

    it('accepts a draw in round robin and the group stage', () => {
      const roundRobin = tournamentOf(TournamentMode.ROUND_ROBIN, 2)
      const groups = tournamentOf(TournamentMode.GROUPS_PLAYOFFS, 6)
      const groupMatch = groups.matches[0]
      const [first, second] = teamsBySlot(groupMatch)

      expect(
        normalizeResult(
          roundRobin,
          roundRobin.matches[0],
          input([101, 5, null], [102, 5, null]),
        ),
      ).toEqual([
        { teamId: 101, score: 5, rank: 1 },
        { teamId: 102, score: 5, rank: 1 },
      ])
      expect(
        normalizeResult(
          groups,
          groupMatch,
          input([first, 0, null], [second, 0, null]),
        ).map((entry) => entry.rank),
      ).toEqual([1, 1])
    })

    it('refuses a missing, negative, fractional or too high score', () => {
      for (const score of [null, -1, 1.5, TOURNAMENT_SCORE_LIMIT + 1]) {
        expect(
          errorOf(() =>
            normalizeResult(
              tournament,
              match,
              input([101, score, null], [102, 0, null]),
            ),
          ),
        ).toBe(ErrorCodes.tournamentResultInvalid)
      }
    })

    it('refuses a missing, foreign or repeated team', () => {
      for (const entries of [
        input([101, 1, null]),
        input([101, 1, null], [103, 0, null]),
        input([101, 1, null], [101, 0, null]),
        input([101, 1, null], [102, 0, null], [103, 0, null]),
      ]) {
        expect(errorOf(() => normalizeResult(tournament, match, entries))).toBe(
          ErrorCodes.tournamentResultInvalid,
        )
      }
    })
  })

  describe('rank', () => {
    const tournament = tournamentOf(TournamentMode.SINGLE_ELIMINATION, 4, {
      matchSize: 4,
      advancePerMatch: 1,
    })
    const [match] = tournament.matches

    it('accepts every rank once, with optional scores', () => {
      expect(
        normalizeResult(
          tournament,
          match,
          input([101, null, 3], [102, 7, 1], [103, null, 4], [104, 0, 2]),
        ),
      ).toEqual([
        { teamId: 101, score: null, rank: 3 },
        { teamId: 102, score: 7, rank: 1 },
        { teamId: 103, score: null, rank: 4 },
        { teamId: 104, score: 0, rank: 2 },
      ])
    })

    it('refuses shared or missing ranks', () => {
      for (const entries of [
        input([101, null, 1], [102, null, 1], [103, null, 3], [104, null, 4]),
        input([101, null, 1], [102, null, 2], [103, null, 3], [104, null, 5]),
        input(
          [101, null, 1],
          [102, null, 2],
          [103, null, 3],
          [104, null, null],
        ),
        input([101, -1, 1], [102, null, 2], [103, null, 3], [104, null, 4]),
      ]) {
        expect(errorOf(() => normalizeResult(tournament, match, entries))).toBe(
          ErrorCodes.tournamentResultInvalid,
        )
      }
    })
  })

  describe('rank points', () => {
    const tournament = tournamentOf(TournamentMode.FFA_RANK_POINTS, 4)
    const [match] = tournament.matches

    it('accepts shared ranks', () => {
      expect(
        normalizeResult(
          tournament,
          match,
          input([101, null, 1], [102, null, 1], [103, 3, 3], [104, null, 4]),
        ).map((entry) => entry.rank),
      ).toEqual([1, 1, 3, 4])
    })

    it('refuses a rank beyond the team count', () => {
      expect(
        errorOf(() =>
          normalizeResult(
            tournament,
            match,
            input(
              [101, null, 1],
              [102, null, 2],
              [103, null, 3],
              [104, null, 5],
            ),
          ),
        ),
      ).toBe(ErrorCodes.tournamentResultInvalid)
    })
  })

  describe('in-game score', () => {
    const tournament = tournamentOf(TournamentMode.FFA_SCORE, 3)
    const [match] = tournament.matches

    it('ranks by score, equal scores share the rank', () => {
      expect(
        normalizeResult(
          tournament,
          match,
          input([101, 30, 3], [102, 30, null], [103, 10, 1]),
        ),
      ).toEqual([
        { teamId: 101, score: 30, rank: 1 },
        { teamId: 102, score: 30, rank: 1 },
        { teamId: 103, score: 10, rank: 3 },
      ])
    })

    it('accepts negative scores', () => {
      expect(
        normalizeResult(
          tournament,
          match,
          input(
            [101, -5, null],
            [102, 0, null],
            [103, -TOURNAMENT_SCORE_LIMIT, null],
          ),
        ).map((entry) => entry.rank),
      ).toEqual([2, 1, 3])
    })

    it('needs every score', () => {
      expect(
        errorOf(() =>
          normalizeResult(
            tournament,
            match,
            input([101, 30, 1], [102, null, 2], [103, 10, 3]),
          ),
        ),
      ).toBe(ErrorCodes.tournamentResultInvalid)
    })
  })
})

describe('applyResult', () => {
  it('refuses an unknown or a pending match', () => {
    const tournament = tournamentOf(TournamentMode.SINGLE_ELIMINATION, 4)
    const final = find(tournament, BRACKET, 2, 0)

    expect(errorOf(() => applyResult(tournament, 'unknown', []))).toBe(
      ErrorCodes.notFound,
    )
    expect(errorOf(() => applyResult(tournament, final.key, []))).toBe(
      ErrorCodes.tournamentMatchNotReady,
    )
  })

  it('writes the result and leaves the given tournament untouched', () => {
    const tournament = tournamentOf(TournamentMode.SINGLE_ELIMINATION, 4)
    const before = structuredClone(tournament)
    const semiFinal = find(tournament, BRACKET, 1, 0)
    const matches = applyResult(tournament, semiFinal.key, [
      { teamId: 101, score: 2, rank: 1 },
      { teamId: 104, score: 1, rank: 2 },
    ])

    expect(tournament).toEqual(before)
    expect(matches.find((match) => match.key === semiFinal.key)).toMatchObject({
      status: DONE,
      isBye: false,
      teams: [
        { teamId: 101, slot: 0, score: 2, rank: 1 },
        { teamId: 104, slot: 1, score: 1, rank: 2 },
      ],
    })
  })

  describe('corrections in single elimination', () => {
    let tournament = tournamentOf(TournamentMode.SINGLE_ELIMINATION, 4)

    tournament = playBySeed(tournament, find(tournament, BRACKET, 1, 0))
    tournament = playBySeed(tournament, find(tournament, BRACKET, 1, 1))

    it('swaps the team in the next match at the same slot', () => {
      const corrected = play(
        tournament,
        find(tournament, BRACKET, 1, 0),
        [2, 1],
      )
      const final = find(corrected, BRACKET, 2, 0)

      expect([...final.teams].sort((a, b) => a.slot - b.slot)).toEqual([
        { teamId: 104, slot: 0, score: null, rank: null },
        { teamId: 102, slot: 1, score: null, rank: null },
      ])
      expect(final.status).toBe(READY)
      expect(find(corrected, BRACKET, 1, 0).teams).toEqual([
        { teamId: 101, slot: 0, score: null, rank: 2 },
        { teamId: 104, slot: 1, score: null, rank: 1 },
      ])
    })

    it('refuses the correction once the next match has a result', () => {
      const finished = playBySeed(tournament, find(tournament, BRACKET, 2, 0))

      expect(
        errorOf(() => play(finished, find(finished, BRACKET, 1, 0), [2, 1])),
      ).toBe(ErrorCodes.tournamentResultLocked)
    })

    it('refuses the correction while the next match is reported', () => {
      const final = find(tournament, BRACKET, 2, 0)
      const reported = {
        ...tournament,
        matches: tournament.matches.map((match) =>
          match.key === final.key ? { ...match, status: REPORTED } : match,
        ),
      }

      expect(
        errorOf(() => play(reported, find(reported, BRACKET, 1, 0), [2, 1])),
      ).toBe(ErrorCodes.tournamentResultLocked)
    })

    it('corrects the final itself', () => {
      const finished = playBySeed(tournament, find(tournament, BRACKET, 2, 0))
      const corrected = play(finished, find(finished, BRACKET, 2, 0), [2, 1])
      const final = find(corrected, BRACKET, 2, 0)

      expect(final.status).toBe(DONE)
      expect(final.teams).toEqual([
        { teamId: 101, slot: 0, score: null, rank: 2 },
        { teamId: 102, slot: 1, score: null, rank: 1 },
      ])
    })
  })

  describe('corrections through a bye in double elimination', () => {
    let tournament = tournamentOf(TournamentMode.DOUBLE_ELIMINATION, 5)

    // 4 v 5, the loser 105 passes the losers round 1 bye
    tournament = playBySeed(tournament, find(tournament, BRACKET, 1, 1))

    it('moves the new loser through the bye instead of the old one', () => {
      expect(teamsBySlot(find(tournament, LOSERS, 2, 0))).toEqual([105])

      const corrected = play(
        tournament,
        find(tournament, BRACKET, 1, 1),
        [2, 1],
      )
      const losersBye = find(corrected, LOSERS, 1, 0)

      expect(teamsBySlot(find(corrected, LOSERS, 2, 0))).toEqual([104])
      expect(losersBye).toMatchObject({
        status: DONE,
        isBye: true,
        teams: [{ teamId: 104, slot: 1, score: null, rank: 1 }],
      })
      expect(teamsBySlot(find(corrected, BRACKET, 2, 0))).toEqual([101, 105])
    })

    it('refuses the correction once the match behind the bye has a result', () => {
      let played = playBySeed(tournament, find(tournament, BRACKET, 2, 1))

      played = playBySeed(played, find(played, LOSERS, 2, 0))

      expect(
        errorOf(() => play(played, find(played, BRACKET, 1, 1), [2, 1])),
      ).toBe(ErrorCodes.tournamentResultLocked)
    })
  })

  describe('corrections in placementElimination', () => {
    it('regenerates the placement bracket fed by the round while it has no result', () => {
      let tournament = tournamentOf(TournamentMode.PLACEMENT_ELIMINATION, 8)

      for (const position of [0, 1, 2, 3]) {
        tournament = playBySeed(
          tournament,
          find(tournament, BRACKET, 1, position),
        )
      }

      expect(
        tournament.matches
          .filter((match) => match.stage === PLACEMENT && match.round === 1)
          .map(teamsBySlot),
      ).toEqual([
        [105, 108],
        [106, 107],
      ])

      const corrected = play(
        tournament,
        find(tournament, BRACKET, 1, 0),
        [2, 1],
      )
      const placement = corrected.matches.filter(
        (match) => match.stage === PLACEMENT,
      )

      expect(placement).toHaveLength(3)
      expect(
        placement.filter((match) => match.round === 1).map(teamsBySlot),
      ).toEqual([
        [101, 107],
        [105, 106],
      ])
      expect(teamsBySlot(find(corrected, BRACKET, 2, 0))).toEqual([108, 104])

      const placed = playBySeed(corrected, find(corrected, PLACEMENT, 1, 0, 5))

      expect(
        errorOf(() => play(placed, find(placed, BRACKET, 1, 0), [1, 2])),
      ).toBe(ErrorCodes.tournamentResultLocked)
    })

    it('regenerates a placement bracket that holds only a bye', () => {
      let tournament = tournamentOf(TournamentMode.PLACEMENT_ELIMINATION, 5)

      tournament = playBySeed(tournament, find(tournament, BRACKET, 1, 1))

      expect(teamsBySlot(find(tournament, PLACEMENT, 1, 0, 5))).toEqual([105])

      const corrected = play(
        tournament,
        find(tournament, BRACKET, 1, 1),
        [2, 1],
      )
      const placement = corrected.matches.filter(
        (match) => match.stage === PLACEMENT,
      )

      expect(placement).toHaveLength(1)
      expect(placement[0]).toMatchObject({
        status: DONE,
        isBye: true,
        teams: [{ teamId: 104, slot: 0, score: null, rank: 1 }],
      })
    })
  })

  describe('corrections in groupsPlayoffs', () => {
    it('corrects a group match until the playoffs exist', () => {
      let tournament = tournamentOf(TournamentMode.GROUPS_PLAYOFFS, 6, {
        advancePerGroup: 1,
      })
      const groupMatches = tournament.matches.filter(
        (match) => match.stage === GROUP,
      )

      groupMatches.forEach((match) => {
        tournament = playBySeed(tournament, match)
      })

      expect(tournament.matches.some((match) => match.stage === PLAYOFFS)).toBe(
        true,
      )
      expect(errorOf(() => play(tournament, groupMatches[0], [2, 1]))).toBe(
        ErrorCodes.tournamentResultLocked,
      )

      const open = tournamentOf(TournamentMode.GROUPS_PLAYOFFS, 6, {
        advancePerGroup: 1,
      })
      const first = playBySeed(open, open.matches[0])
      const corrected = play(first, open.matches[0], [2, 1])

      expect(corrected.matches[0]).toMatchObject({
        status: DONE,
        teams: [
          { teamId: 104, slot: 0, score: null, rank: 2 },
          { teamId: 105, slot: 1, score: null, rank: 1 },
        ],
      })
      expect(corrected.matches.some((match) => match.status === PENDING)).toBe(
        false,
      )
    })
  })
})

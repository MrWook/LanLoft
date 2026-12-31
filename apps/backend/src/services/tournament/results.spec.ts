import { describe, expect, it } from 'vitest'
import {
  TOURNAMENT_SCORE_LIMIT,
  TournamentMatchStage,
  TournamentMatchStatus,
  TournamentMode,
} from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import {
  find,
  play,
  playBySeed,
  teamsBySlot,
  tournamentOf,
} from '~/tests/tournament/engine'
import { ErrorCodes } from '../../fastify/errors/customErrors'
import { applyResult, normalizeResult } from './results'
import TournamentError from './TournamentError'
import type { EngineTournament, ResultInput } from './types'

const { BRACKET, LOSERS, GRAND_FINAL, PLACEMENT, GROUP, PLAYOFFS, ROUND } =
  TournamentMatchStage
const { READY, REPORTED, DONE } = TournamentMatchStatus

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

    it('accepts a draw in a Swiss match', () => {
      const swiss = tournamentOf(TournamentMode.SWISS, 4)
      const [first, second] = teamsBySlot(swiss.matches[0])

      expect(
        normalizeResult(
          swiss,
          swiss.matches[0],
          input([first, 2, null], [second, 2, null]),
        ).map((entry) => entry.rank),
      ).toEqual([1, 1])
    })

    it('refuses a draw in another mode', () => {
      const double = tournamentOf(TournamentMode.DOUBLE_ELIMINATION, 4)
      const bracketMatch = find(double, BRACKET, 1, 0)
      const [first, second] = teamsBySlot(bracketMatch)

      expect(
        errorOf(() =>
          normalizeResult(
            double,
            bracketMatch,
            input([first, 1, null], [second, 1, null]),
          ),
        ),
      ).toBe(ErrorCodes.tournamentResultInvalid)
    })

    it('refuses a draw in the top cut of a Swiss tournament', () => {
      const swiss = tournamentOf(TournamentMode.SWISS, 2, {
        rounds: 1,
        topCut: 2,
      })
      const played = playBySeed(swiss, find(swiss, ROUND, 1, 0))
      const final = find(played, PLAYOFFS, 1, 0)

      expect(
        errorOf(() =>
          normalizeResult(played, final, input([101, 1, null], [102, 1, null])),
        ),
      ).toBe(ErrorCodes.tournamentResultInvalid)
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

  it('refuses a bye', () => {
    const tournament = tournamentOf(TournamentMode.SINGLE_ELIMINATION, 5)
    const bye = find(tournament, BRACKET, 1, 0)

    expect(bye.isBye).toBe(true)
    expect(
      errorOf(() =>
        applyResult(tournament, bye.key, [{ teamId: 101, score: 1, rank: 1 }]),
      ),
    ).toBe(ErrorCodes.tournamentMatchNotReady)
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
        find(tournament, BRACKET, 1, 0).key,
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
        errorOf(() =>
          play(finished, find(finished, BRACKET, 1, 0).key, [2, 1]),
        ),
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
        errorOf(() =>
          play(reported, find(reported, BRACKET, 1, 0).key, [2, 1]),
        ),
      ).toBe(ErrorCodes.tournamentResultLocked)
    })

    it('corrects the final itself', () => {
      const finished = playBySeed(tournament, find(tournament, BRACKET, 2, 0))
      const corrected = play(
        finished,
        find(finished, BRACKET, 2, 0).key,
        [2, 1],
      )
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
        find(tournament, BRACKET, 1, 1).key,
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
        errorOf(() => play(played, find(played, BRACKET, 1, 1).key, [2, 1])),
      ).toBe(ErrorCodes.tournamentResultLocked)
    })
  })

  describe('corrections of a grand final with a bracket reset', () => {
    let tournament = tournamentOf(TournamentMode.DOUBLE_ELIMINATION, 2)

    tournament = play(tournament, find(tournament, BRACKET, 1, 0).key, [1, 2])
    // 102, the losers bracket champion, wins the first grand final
    tournament = play(
      tournament,
      find(tournament, GRAND_FINAL, 1, 0).key,
      [2, 1],
    )

    it('takes the second grand final back when the winners bracket champion wins after all', () => {
      const corrected = play(
        tournament,
        find(tournament, GRAND_FINAL, 1, 0).key,
        [1, 2],
      )

      expect(
        corrected.matches.filter((match) => match.stage === GRAND_FINAL),
      ).toHaveLength(1)
      expect(find(corrected, GRAND_FINAL, 1, 0)).toMatchObject({
        status: DONE,
        nextKey: null,
        nextSlot: null,
        loserNextKey: null,
        loserNextSlot: null,
      })
    })

    it('draws the second grand final again on a correction that keeps the winner', () => {
      const corrected = play(
        tournament,
        find(tournament, GRAND_FINAL, 1, 0).key,
        [2, 1],
        [0, 3],
      )

      expect(find(corrected, GRAND_FINAL, 1, 0).teams).toContainEqual({
        teamId: 102,
        slot: 1,
        score: 3,
        rank: 1,
      })
      expect(teamsBySlot(find(corrected, GRAND_FINAL, 2, 0))).toEqual([
        101, 102,
      ])
    })

    it('refuses the correction once the second grand final has a result', () => {
      const finished = playBySeed(
        tournament,
        find(tournament, GRAND_FINAL, 2, 0),
      )

      expect(
        errorOf(() =>
          play(finished, find(finished, GRAND_FINAL, 1, 0).key, [1, 2]),
        ),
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
        find(tournament, BRACKET, 1, 0).key,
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
        errorOf(() => play(placed, find(placed, BRACKET, 1, 0).key, [1, 2])),
      ).toBe(ErrorCodes.tournamentResultLocked)
    })

    it('regenerates a placement bracket that holds only a bye', () => {
      let tournament = tournamentOf(TournamentMode.PLACEMENT_ELIMINATION, 5)

      tournament = playBySeed(tournament, find(tournament, BRACKET, 1, 1))

      expect(teamsBySlot(find(tournament, PLACEMENT, 1, 0, 5))).toEqual([105])

      const corrected = play(
        tournament,
        find(tournament, BRACKET, 1, 1).key,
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
    // Group 1 holds 101, 104, 105, 108, group 2 102, 103, 106, 107, the better seed won every group match
    let drawn = tournamentOf(TournamentMode.GROUPS_PLAYOFFS, 8)

    drawn.matches
      .filter((match) => match.stage === GROUP)
      .forEach((match) => {
        drawn = playBySeed(drawn, match)
      })

    const playoffs = (tournament: EngineTournament) =>
      tournament.matches.filter((match) => match.stage === PLAYOFFS)
    const firstPlayoffRound = (tournament: EngineTournament) =>
      playoffs(tournament)
        .filter((match) => match.round === 1)
        .map(teamsBySlot)

    it('corrects the last group match right after the playoffs were drawn', () => {
      const last = find(drawn, GROUP, 3, 1, 2)

      expect(teamsBySlot(last)).toEqual([106, 107])
      expect(firstPlayoffRound(drawn)).toEqual([
        [101, 103],
        [102, 104],
      ])

      const corrected = play(drawn, last.key, [2, 1], [0, 1])

      expect(find(corrected, GROUP, 3, 1, 2).teams).toEqual([
        { teamId: 106, slot: 0, score: 0, rank: 2 },
        { teamId: 107, slot: 1, score: 1, rank: 1 },
      ])
      expect(playoffs(corrected)).toHaveLength(3)
      expect(firstPlayoffRound(corrected)).toEqual([
        [101, 103],
        [102, 104],
      ])
      expect(
        playoffs(corrected)
          .filter((match) => match.round === 1)
          .every((match) => match.status === READY),
      ).toBe(true)
    })

    it('draws the playoffs again with the team the correction sends through', () => {
      // 105 beats 104 instead and finishes second in group 1
      const corrected = play(
        drawn,
        find(drawn, GROUP, 1, 1, 1).key,
        [2, 1],
        [0, 1],
      )
      const playoffTeams = playoffs(corrected).flatMap(teamsBySlot)

      expect(firstPlayoffRound(corrected)).toEqual([
        [101, 103],
        [102, 105],
      ])
      expect(playoffTeams).toContain(105)
      expect(playoffTeams).not.toContain(104)
    })

    it('refuses a group correction once a playoff match has a result', () => {
      const played = playBySeed(drawn, find(drawn, PLAYOFFS, 1, 0))

      expect(
        errorOf(() =>
          play(played, find(played, GROUP, 1, 1, 1).key, [2, 1], [0, 1]),
        ),
      ).toBe(ErrorCodes.tournamentResultLocked)
    })
  })

  describe('corrections in a Swiss tournament', () => {
    // Round 1 played by seed: 101 beat 103 and 102 beat 104, so round 2 pairs 101 v 102 and 103 v 104
    const firstRound = () => {
      const tournament = tournamentOf(TournamentMode.SWISS, 4)
      const halfPlayed = playBySeed(tournament, find(tournament, ROUND, 1, 0))

      return playBySeed(halfPlayed, find(halfPlayed, ROUND, 1, 1))
    }
    const roundPairs = (tournament: EngineTournament, round: number) =>
      tournament.matches
        .filter((match) => match.stage === ROUND && match.round === round)
        .sort((a, b) => a.position - b.position)
        .map(teamsBySlot)

    it('refuses a correction once the next round has a result', () => {
      const paired = firstRound()
      const played = playBySeed(paired, find(paired, ROUND, 2, 1))

      expect(
        errorOf(() =>
          play(played, find(played, ROUND, 1, 0).key, [2, 1], [0, 1]),
        ),
      ).toBe(ErrorCodes.tournamentResultLocked)
    })

    it('pairs the next round again after a correction', () => {
      const paired = firstRound()
      const corrected = play(
        paired,
        find(paired, ROUND, 1, 0).key,
        [2, 1],
        [0, 1],
      )

      expect(roundPairs(corrected, 2)).toEqual([
        [102, 103],
        [101, 104],
      ])
      expect(
        corrected.matches.filter(
          (match) => match.stage === ROUND && match.round === 2,
        ),
      ).toHaveLength(2)
    })
  })
})

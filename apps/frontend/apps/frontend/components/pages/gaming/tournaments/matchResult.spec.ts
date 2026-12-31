import { describe, expect, it } from 'vitest'
import {
  TOURNAMENT_SCORE_LIMIT,
  TournamentMatchStage,
  TournamentMode,
  TournamentResultKind,
} from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import { evaluateResult, isRankKind, type ResultEntry } from './matchResult'

const { SCORE, RANK, RANK_POINTS, IN_GAME_SCORE } = TournamentResultKind
const { SINGLE_ELIMINATION, ROUND_ROBIN } = TournamentMode
const { BRACKET, GROUP } = TournamentMatchStage

const validation = 'pages.tournaments.match.validation'
const required = { problem: { key: `${validation}.required` } }
const rangeOf = (min: number) => ({
  problem: {
    key: `${validation}.range`,
    params: { min, max: TOURNAMENT_SCORE_LIMIT },
  },
})

// The teams 1, 2, ... with the scores given as the text of their fields
const scores = (...texts: string[]): Record<number, ResultEntry> =>
  Object.fromEntries(
    texts.map((score, index) => [index + 1, { score, rank: null }]),
  )
// The teams 1, 2, ... with the ranks given and no score
const ranks = (...places: (number | null)[]): Record<number, ResultEntry> =>
  Object.fromEntries(
    places.map((rank, index) => [index + 1, { score: '', rank }]),
  )

const evaluate = (
  kind: TournamentResultKind,
  entries: Record<number, ResultEntry>,
  teamCount = Object.keys(entries).length,
  mode: TournamentMode = SINGLE_ELIMINATION,
  stage: TournamentMatchStage = BRACKET,
) =>
  evaluateResult(
    kind,
    mode,
    stage,
    Array.from({ length: teamCount }, (_, index) => index + 1),
    entries,
  )

describe('isRankKind', () => {
  it.each([
    [RANK, true],
    [RANK_POINTS, true],
    [SCORE, false],
    [IN_GAME_SCORE, false],
  ])('should say for %s: %s', (kind, expected) => {
    expect(isRankKind(kind)).toBe(expected)
  })
})

describe('evaluateResult', () => {
  describe('score', () => {
    it('should send the scores of the teams in their order, without ranks', () => {
      expect(evaluate(SCORE, scores('16', '12'))).toEqual({
        teams: [
          { teamId: 1, score: 16, rank: null },
          { teamId: 2, score: 12, rank: null },
        ],
      })
    })

    it('should send ranks as null even when the entry holds one', () => {
      expect(
        evaluate(SCORE, {
          1: { score: '2', rank: 1 },
          2: { score: '1', rank: 2 },
        }),
      ).toEqual({
        teams: [
          { teamId: 1, score: 2, rank: null },
          { teamId: 2, score: 1, rank: null },
        ],
      })
    })

    it('should ignore the spaces around a score', () => {
      expect(evaluate(SCORE, scores(' 3 ', '1'))).toEqual({
        teams: [
          { teamId: 1, score: 3, rank: null },
          { teamId: 2, score: 1, rank: null },
        ],
      })
    })

    it.each([[''], ['   ']])(
      'should ask for the score of every team: "%s" is none',
      (empty) => {
        expect(evaluate(SCORE, scores('16', empty))).toEqual(required)
      },
    )

    it('should ask for the score of a team that has no entry', () => {
      expect(evaluate(SCORE, scores('16'), 2)).toEqual(required)
    })

    it.each([
      ['a negative score', '-1'],
      ['a score above the limit', String(TOURNAMENT_SCORE_LIMIT + 1)],
      ['a fraction', '1.5'],
      ['a number with an exponent', '1e3'],
      ['a text', 'abc'],
    ])('should refuse %s', (_name, score) => {
      expect(evaluate(SCORE, scores(score, '3'))).toEqual(rangeOf(0))
    })

    it('should take the limits', () => {
      expect(
        evaluate(SCORE, scores(String(TOURNAMENT_SCORE_LIMIT), '0')),
      ).toEqual({
        teams: [
          { teamId: 1, score: TOURNAMENT_SCORE_LIMIT, rank: null },
          { teamId: 2, score: 0, rank: null },
        ],
      })
    })

    describe('a draw', () => {
      it('should be refused in the bracket of an elimination', () => {
        expect(evaluate(SCORE, scores('10', '10'))).toEqual({
          problem: { key: `${validation}.noDraw` },
        })
      })

      it('should be refused in the playoffs of groups and playoffs', () => {
        expect(
          evaluate(
            SCORE,
            scores('0', '0'),
            2,
            TournamentMode.GROUPS_PLAYOFFS,
            TournamentMatchStage.PLAYOFFS,
          ),
        ).toEqual({ problem: { key: `${validation}.noDraw` } })
      })

      it('should be allowed in round robin', () => {
        expect(
          evaluate(
            SCORE,
            scores('10', '10'),
            2,
            ROUND_ROBIN,
            TournamentMatchStage.ROUND,
          ),
        ).toEqual({
          teams: [
            { teamId: 1, score: 10, rank: null },
            { teamId: 2, score: 10, rank: null },
          ],
        })
      })

      it('should be allowed in the group stage', () => {
        expect(
          evaluate(
            SCORE,
            scores('2', '2'),
            2,
            TournamentMode.GROUPS_PLAYOFFS,
            GROUP,
          ),
        ).toHaveProperty('teams')
      })

      it('should not be one when only a lower score is shared', () => {
        expect(evaluate(SCORE, scores('5', '1', '1'))).toHaveProperty('teams')
      })
    })
  })

  describe('rank', () => {
    it('should send the ranks with the optional scores', () => {
      expect(
        evaluate(RANK, {
          1: { score: '', rank: 3 },
          2: { score: '25', rank: 1 },
          3: { score: '', rank: 2 },
        }),
      ).toEqual({
        teams: [
          { teamId: 1, score: null, rank: 3 },
          { teamId: 2, score: 25, rank: 1 },
          { teamId: 3, score: null, rank: 2 },
        ],
      })
    })

    it('should ask for the rank of every team', () => {
      expect(evaluate(RANK, ranks(1, null, 3))).toEqual(required)
    })

    it('should ask for the rank of a team that has no entry', () => {
      expect(evaluate(RANK, ranks(1, 2), 3)).toEqual(required)
    })

    it('should give every place only once', () => {
      expect(evaluate(RANK, ranks(1, 1, 3))).toEqual({
        problem: { key: `${validation}.rankUnique` },
      })
    })

    it('should refuse a score that is not in range, the places are fine', () => {
      expect(
        evaluate(RANK, {
          1: { score: '-3', rank: 1 },
          2: { score: '', rank: 2 },
        }),
      ).toEqual(rangeOf(0))
      expect(
        evaluate(RANK, {
          1: { score: String(TOURNAMENT_SCORE_LIMIT + 1), rank: 1 },
          2: { score: '', rank: 2 },
        }),
      ).toEqual(rangeOf(0))
    })

    it('should take the limits of an optional score', () => {
      expect(
        evaluate(RANK, {
          1: { score: String(TOURNAMENT_SCORE_LIMIT), rank: 1 },
          2: { score: '0', rank: 2 },
        }),
      ).toHaveProperty('teams')
    })
  })

  describe('rank points', () => {
    it('should let the teams share a place', () => {
      expect(evaluate(RANK_POINTS, ranks(1, 1, 3))).toEqual({
        teams: [
          { teamId: 1, score: null, rank: 1 },
          { teamId: 2, score: null, rank: 1 },
          { teamId: 3, score: null, rank: 3 },
        ],
      })
    })

    it('should still ask for the rank of every team', () => {
      expect(evaluate(RANK_POINTS, ranks(1, null))).toEqual(required)
    })

    it('should take an optional score and refuse one that is not in range', () => {
      expect(
        evaluate(RANK_POINTS, {
          1: { score: '7', rank: 1 },
          2: { score: '', rank: 2 },
        }),
      ).toEqual({
        teams: [
          { teamId: 1, score: 7, rank: 1 },
          { teamId: 2, score: null, rank: 2 },
        ],
      })
      expect(
        evaluate(RANK_POINTS, {
          1: { score: '1.5', rank: 1 },
          2: { score: '', rank: 2 },
        }),
      ).toEqual(rangeOf(0))
    })
  })

  describe('in-game score', () => {
    it('should take scores below zero and equal scores, and send no ranks', () => {
      expect(
        evaluate(IN_GAME_SCORE, {
          1: { score: '-5', rank: 1 },
          2: { score: '-5', rank: 2 },
          3: { score: '12', rank: 3 },
        }),
      ).toEqual({
        teams: [
          { teamId: 1, score: -5, rank: null },
          { teamId: 2, score: -5, rank: null },
          { teamId: 3, score: 12, rank: null },
        ],
      })
    })

    it('should ask for the score of every team', () => {
      expect(evaluate(IN_GAME_SCORE, scores('5', ''))).toEqual(required)
    })

    it.each([
      ['below', String(-TOURNAMENT_SCORE_LIMIT - 1)],
      ['above', String(TOURNAMENT_SCORE_LIMIT + 1)],
    ])('should refuse a score %s the limits', (_direction, score) => {
      expect(evaluate(IN_GAME_SCORE, scores(score, '1', '2'))).toEqual(
        rangeOf(-TOURNAMENT_SCORE_LIMIT),
      )
    })

    it('should take both limits', () => {
      expect(
        evaluate(
          IN_GAME_SCORE,
          scores(
            String(-TOURNAMENT_SCORE_LIMIT),
            String(TOURNAMENT_SCORE_LIMIT),
          ),
        ),
      ).toHaveProperty('teams')
    })
  })
})

import { describe, expect, it } from 'vitest'
import {
  DEFAULT_POINTS_PER_RANK,
  TournamentMode,
  TournamentResultKind,
} from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import {
  getResultKind,
  resolveTournamentSettings,
  swissRoundCount,
  toServedTournamentSettings,
  validateTournamentSettings,
} from '@repo/shared/src/api/gaming/tournaments/tournamentSettings'

describe('resolveTournamentSettings', () => {
  it('fills the defaults of a single elimination', () => {
    expect(
      resolveTournamentSettings(TournamentMode.SINGLE_ELIMINATION, {}),
    ).toEqual({
      matchSize: 2,
      advancePerMatch: 1,
      thirdPlaceMatch: false,
      bestOf: 1,
      groupCount: 2,
      advancePerGroup: 2,
      pointsWin: 3,
      pointsDraw: 1,
      pointsLoss: 0,
      rounds: 3,
      pointsPerRank: [10, 8, 6, 5, 4, 3, 2, 1],
      topCut: 0,
    })
    expect(DEFAULT_POINTS_PER_RANK).toEqual([10, 8, 6, 5, 4, 3, 2, 1])
  })

  it('lets the free for all modes default to one match for everyone', () => {
    expect(
      resolveTournamentSettings(TournamentMode.FFA_RANK_POINTS, {}).matchSize,
    ).toBeNull()
    expect(
      resolveTournamentSettings(TournamentMode.FFA_SCORE, {}).matchSize,
    ).toBeNull()
    expect(
      resolveTournamentSettings(TournamentMode.FFA_RANK_POINTS, {
        matchSize: 8,
      }).matchSize,
    ).toBe(8)
  })

  it.each([
    TournamentMode.DOUBLE_ELIMINATION,
    TournamentMode.ROUND_ROBIN,
    TournamentMode.GROUPS_PLAYOFFS,
    TournamentMode.SWISS,
  ])('forces 1v1 in %s', (mode) => {
    const settings = resolveTournamentSettings(mode, {
      matchSize: 4,
      advancePerMatch: 2,
    })

    expect(settings.matchSize).toBe(2)
    expect(settings.advancePerMatch).toBe(1)
  })

  it('keeps the given values', () => {
    const settings = resolveTournamentSettings(
      TournamentMode.PLACEMENT_ELIMINATION,
      { matchSize: 4, advancePerMatch: 2, pointsPerRank: [5, 3] },
    )

    expect(settings.matchSize).toBe(4)
    expect(settings.advancePerMatch).toBe(2)
    expect(settings.pointsPerRank).toEqual([5, 3])
  })
})

describe('the settings of a Swiss tournament', () => {
  const roundsOf = (teamCount?: number) =>
    resolveTournamentSettings(TournamentMode.SWISS, {}, teamCount).rounds

  it('defaults rounds to log2 of the teams', () => {
    expect(roundsOf(8)).toBe(3)
    expect(roundsOf(9)).toBe(4)
    expect(roundsOf(64)).toBe(6)
    expect(roundsOf(3)).toBe(2)
    expect(roundsOf(2)).toBe(1)
  })

  it('leaves the rounds open until the teams are known', () => {
    expect(roundsOf()).toBe(0)
    expect(swissRoundCount(0, 8)).toBe(3)
    expect(swissRoundCount(5, 8)).toBe(5)
  })

  it('keeps the given rounds', () => {
    expect(
      resolveTournamentSettings(TournamentMode.SWISS, { rounds: 5 }, 8).rounds,
    ).toBe(5)
  })

  it('refuses more rounds than teams minus one', () => {
    expect(
      validateTournamentSettings(TournamentMode.SWISS, { rounds: 4 }, 4),
    ).toBe(false)
    expect(
      validateTournamentSettings(TournamentMode.SWISS, { rounds: 3 }, 4),
    ).toBe(true)
    // Without the teams any number of rounds the schema allows passes, the start checks it again
    expect(
      validateTournamentSettings(TournamentMode.SWISS, { rounds: 20 }),
    ).toBe(true)
  })

  it.each([0, 2, 4, 8])('accepts a top cut of 0, 2, 4 or 8 (%i)', (topCut) => {
    expect(validateTournamentSettings(TournamentMode.SWISS, { topCut })).toBe(
      true,
    )
  })

  it.each([1, 3, 6])('refuses a top cut of %i', (topCut) => {
    expect(validateTournamentSettings(TournamentMode.SWISS, { topCut })).toBe(
      false,
    )
  })
})

describe('toServedTournamentSettings', () => {
  it('leaves out the rounds of a Swiss tournament whose rounds follow its teams', () => {
    const served = toServedTournamentSettings(TournamentMode.SWISS, {})

    expect(served).not.toHaveProperty('rounds')
    expect(served.topCut).toBe(0)
  })

  it('serves the rounds a Swiss tournament has set', () => {
    expect(
      toServedTournamentSettings(TournamentMode.SWISS, { rounds: 5 }).rounds,
    ).toBe(5)
  })

  it('serves the default rounds of the other modes', () => {
    expect(
      toServedTournamentSettings(TournamentMode.FFA_SCORE, {}).rounds,
    ).toBe(3)
  })
})

describe('validateTournamentSettings', () => {
  it.each([
    {},
    { matchSize: 4, advancePerMatch: 2 },
    { matchSize: 3, advancePerMatch: 1 },
    { thirdPlaceMatch: true },
  ])('accepts %j for a single elimination', (settings) => {
    expect(
      validateTournamentSettings(TournamentMode.SINGLE_ELIMINATION, settings),
    ).toBe(true)
  })

  it.each([
    { matchSize: 4, advancePerMatch: 3 },
    { matchSize: 4, advancePerMatch: 4 },
    { matchSize: 4, advancePerMatch: 2, thirdPlaceMatch: true },
  ])('refuses %j for a single elimination', (settings) => {
    expect(
      validateTournamentSettings(TournamentMode.SINGLE_ELIMINATION, settings),
    ).toBe(false)
  })

  it('refuses a third place match in a placement elimination', () => {
    expect(
      validateTournamentSettings(TournamentMode.PLACEMENT_ELIMINATION, {
        thirdPlaceMatch: true,
      }),
    ).toBe(false)
  })

  it('needs two teams to advance from the groups', () => {
    expect(
      validateTournamentSettings(TournamentMode.GROUPS_PLAYOFFS, {
        groupCount: 1,
        advancePerGroup: 1,
      }),
    ).toBe(false)
    expect(
      validateTournamentSettings(TournamentMode.GROUPS_PLAYOFFS, {
        groupCount: 1,
        advancePerGroup: 2,
      }),
    ).toBe(true)
  })

  it('accepts a free for all of everyone or of at least two', () => {
    expect(validateTournamentSettings(TournamentMode.FFA_SCORE, {})).toBe(true)
    expect(
      validateTournamentSettings(TournamentMode.FFA_RANK_POINTS, {
        matchSize: 4,
      }),
    ).toBe(true)
    expect(
      validateTournamentSettings(TournamentMode.FFA_RANK_POINTS, {
        matchSize: null,
      }),
    ).toBe(true)
  })

  it('accepts the settings of the 1v1 modes', () => {
    expect(validateTournamentSettings(TournamentMode.ROUND_ROBIN, {})).toBe(
      true,
    )
    expect(
      validateTournamentSettings(TournamentMode.DOUBLE_ELIMINATION, {
        matchSize: 4,
        advancePerMatch: 3,
      }),
    ).toBe(true)
  })
})

describe('getResultKind', () => {
  const kindOf = (mode: TournamentMode, matchSize?: number) =>
    getResultKind(mode, resolveTournamentSettings(mode, { matchSize }))

  it('reports a score for 1v1 matches', () => {
    expect(kindOf(TournamentMode.SINGLE_ELIMINATION, 2)).toBe(
      TournamentResultKind.SCORE,
    )
    expect(kindOf(TournamentMode.ROUND_ROBIN)).toBe(TournamentResultKind.SCORE)
    expect(kindOf(TournamentMode.DOUBLE_ELIMINATION)).toBe(
      TournamentResultKind.SCORE,
    )
    expect(kindOf(TournamentMode.GROUPS_PLAYOFFS)).toBe(
      TournamentResultKind.SCORE,
    )
  })

  it('reports a rank for elimination matches of more than two', () => {
    expect(kindOf(TournamentMode.SINGLE_ELIMINATION, 4)).toBe(
      TournamentResultKind.RANK,
    )
    expect(kindOf(TournamentMode.PLACEMENT_ELIMINATION, 4)).toBe(
      TournamentResultKind.RANK,
    )
  })

  it('reports rank points and the in-game score of the free for all modes', () => {
    expect(kindOf(TournamentMode.FFA_RANK_POINTS)).toBe(
      TournamentResultKind.RANK_POINTS,
    )
    expect(kindOf(TournamentMode.FFA_SCORE)).toBe(
      TournamentResultKind.IN_GAME_SCORE,
    )
  })
})

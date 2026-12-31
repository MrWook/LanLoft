import { describe, expect, it } from 'vitest'
import {
  TournamentMatchStage,
  TournamentMatchStatus,
  TournamentMode,
} from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import { toServedTournamentSettings } from '@repo/shared/src/api/gaming/tournaments/tournamentSettings'
import { createMatch, createMatchTeam } from '~~/tests/utils/tournamentDetails'
import {
  groupName,
  isDrawnMatch,
  matchLabel,
  placementPlaces,
  roundLabel,
  settingsSummary,
  summaryRoundLabel,
  type TournamentLabel,
} from './tournamentLabels'

const stages = 'pages.tournaments.stages'
const settingsKey = 'pages.tournaments.settings'

describe('groupName', () => {
  it.each([
    [1, 'A'],
    [2, 'B'],
    [16, 'P'],
  ])('should name group %i %s', (group, name) => {
    expect(groupName(group)).toBe(name)
  })
})

describe('roundLabel', () => {
  describe('bracket and playoffs', () => {
    it.each([TournamentMatchStage.BRACKET, TournamentMatchStage.PLAYOFFS])(
      'should name the last three rounds of the %s',
      (stage) => {
        expect(roundLabel(stage, 3, 3, null)).toEqual({
          key: `${stages}.final`,
        })
        expect(roundLabel(stage, 2, 3, null)).toEqual({
          key: `${stages}.semiFinal`,
        })
        expect(roundLabel(stage, 1, 3, null)).toEqual({
          key: `${stages}.quarterFinal`,
        })
      },
    )

    it('should number the rounds before the quarter final', () => {
      expect(roundLabel(TournamentMatchStage.BRACKET, 1, 4, null)).toEqual({
        key: `${stages}.round`,
        params: { n: 1 },
      })
      expect(roundLabel(TournamentMatchStage.BRACKET, 2, 4, null)).toEqual({
        key: `${stages}.quarterFinal`,
      })
    })

    it('should call the only round of a bracket the final', () => {
      expect(roundLabel(TournamentMatchStage.BRACKET, 1, 1, null)).toEqual({
        key: `${stages}.final`,
      })
    })

    it('should call the first of two rounds the semi final', () => {
      expect(roundLabel(TournamentMatchStage.PLAYOFFS, 1, 2, null)).toEqual({
        key: `${stages}.semiFinal`,
      })
    })
  })

  describe('placement', () => {
    it('should name the places the bracket plays for', () => {
      expect(roundLabel(TournamentMatchStage.PLACEMENT, 1, 2, 5, 8)).toEqual({
        key: `${stages}.places`,
        params: { from: 5, to: 8 },
      })
    })

    it('should name a single place when the end is unknown or the same', () => {
      expect(roundLabel(TournamentMatchStage.PLACEMENT, 1, 2, 5)).toEqual({
        key: `${stages}.place`,
        params: { from: 5 },
      })
      expect(roundLabel(TournamentMatchStage.PLACEMENT, 1, 1, 5, 5)).toEqual({
        key: `${stages}.place`,
        params: { from: 5 },
      })
    })

    it('should fall back to the round without the first place', () => {
      expect(roundLabel(TournamentMatchStage.PLACEMENT, 2, 3, null)).toEqual({
        key: `${stages}.round`,
        params: { n: 2 },
      })
    })
  })

  it('should name the stages that are one match', () => {
    expect(roundLabel(TournamentMatchStage.GRAND_FINAL, 1, 1, null)).toEqual({
      key: `${stages}.grandFinal`,
    })
    expect(roundLabel(TournamentMatchStage.THIRD_PLACE, 1, 1, null)).toEqual({
      key: `${stages}.thirdPlace`,
    })
  })

  it('should name the second grand final the reset', () => {
    expect(roundLabel(TournamentMatchStage.GRAND_FINAL, 2, 2, null)).toEqual({
      key: `${stages}.grandFinalReset`,
    })
  })

  it('should number the rounds of the losers bracket', () => {
    expect(roundLabel(TournamentMatchStage.LOSERS, 3, 5, null)).toEqual({
      key: `${stages}.losersRound`,
      params: { n: 3 },
    })
  })

  it('should name the group by its letter and keep the round', () => {
    expect(roundLabel(TournamentMatchStage.GROUP, 2, 3, 2)).toEqual({
      key: `${stages}.group`,
      params: { name: 'B', n: 2 },
    })
  })

  it('should number the rounds of round robin and free-for-all', () => {
    expect(roundLabel(TournamentMatchStage.ROUND, 4, 5, null)).toEqual({
      key: `${stages}.round`,
      params: { n: 4 },
    })
  })
})

describe('summaryRoundLabel', () => {
  const { BRACKET, PLAYOFFS, PLACEMENT, ROUND, LOSERS, GRAND_FINAL } =
    TournamentMatchStage

  // A match of the summary, of 5 rounds without a grand final unless it says otherwise
  const summaryOf = (
    stage: TournamentMatchStage,
    round: number,
    overrides: Partial<Parameters<typeof summaryRoundLabel>[0]> = {},
  ) => ({
    stage,
    round,
    group: null,
    roundCount: 5,
    hasGrandFinal: false,
    ...overrides,
  })

  it.each([BRACKET, PLAYOFFS])(
    'should name the last rounds of the %s stage like the bracket does',
    (stage) => {
      expect(
        [1, 2, 3, 4, 5].map((round) =>
          summaryRoundLabel(summaryOf(stage, round)),
        ),
      ).toEqual([
        { key: `${stages}.round`, params: { n: 1 } },
        { key: `${stages}.round`, params: { n: 2 } },
        { key: `${stages}.quarterFinal` },
        { key: `${stages}.semiFinal` },
        { key: `${stages}.final` },
      ])
    },
  )

  it('should call the last round of a bracket a grand final follows the winners final', () => {
    expect(
      summaryRoundLabel(summaryOf(BRACKET, 5, { hasGrandFinal: true })),
    ).toEqual({ key: `${stages}.winnersFinal` })
    expect(
      summaryRoundLabel(summaryOf(BRACKET, 4, { hasGrandFinal: true })),
    ).toEqual({ key: `${stages}.semiFinal` })
  })

  it.each([PLACEMENT, ROUND])(
    'should number every round of the %s stage, the last one too',
    (stage) => {
      expect(summaryRoundLabel(summaryOf(stage, 5))).toEqual({
        key: `${stages}.round`,
        params: { n: 5 },
      })
    },
  )

  it('should number a round of a placement bracket whatever place it starts at', () => {
    expect(summaryRoundLabel(summaryOf(PLACEMENT, 2, { group: 5 }))).toEqual({
      key: `${stages}.round`,
      params: { n: 2 },
    })
  })

  it('should number the rounds of the losers bracket, the last one too', () => {
    expect(
      summaryRoundLabel(summaryOf(LOSERS, 5, { hasGrandFinal: true })),
    ).toEqual({ key: `${stages}.losersRound`, params: { n: 5 } })
  })

  it('should name the stages that are one match', () => {
    expect(
      summaryRoundLabel(
        summaryOf(GRAND_FINAL, 1, { roundCount: 1, hasGrandFinal: true }),
      ),
    ).toEqual({ key: `${stages}.grandFinal` })
    expect(
      summaryRoundLabel(
        summaryOf(TournamentMatchStage.THIRD_PLACE, 1, { roundCount: 1 }),
      ),
    ).toEqual({ key: `${stages}.thirdPlace` })
  })

  it('should name the second grand final the reset', () => {
    expect(
      summaryRoundLabel(
        summaryOf(GRAND_FINAL, 2, { roundCount: 2, hasGrandFinal: true }),
      ),
    ).toEqual({ key: `${stages}.grandFinalReset` })
  })

  it('should name the group by its letter', () => {
    expect(
      summaryRoundLabel(summaryOf(TournamentMatchStage.GROUP, 2, { group: 2 })),
    ).toEqual({ key: `${stages}.group`, params: { name: 'B' } })
  })

  it('should fall back to the round for a group match without a group', () => {
    expect(summaryRoundLabel(summaryOf(TournamentMatchStage.GROUP, 2))).toEqual(
      { key: `${stages}.round`, params: { n: 2 } },
    )
  })
})

describe('placementPlaces', () => {
  const { PLACEMENT, BRACKET } = TournamentMatchStage

  it('should span as many places as the bracket has teams, from its first place', () => {
    const matches = [
      createMatch(1, {
        stage: PLACEMENT,
        group: 5,
        teams: [createMatchTeam(1, 0), createMatchTeam(2, 1)],
      }),
      // the winners of both matches meet in the final of the bracket, they are not new teams
      createMatch(2, {
        stage: PLACEMENT,
        group: 5,
        teams: [createMatchTeam(3, 0), createMatchTeam(4, 1)],
      }),
      createMatch(3, {
        stage: PLACEMENT,
        group: 5,
        teams: [createMatchTeam(1, 0), createMatchTeam(3, 1)],
      }),
    ]

    expect(placementPlaces(5, matches)).toEqual({ from: 5, to: 8 })
  })

  it('should leave out the matches of other brackets and of other stages', () => {
    const matches = [
      createMatch(1, {
        stage: PLACEMENT,
        group: 3,
        teams: [createMatchTeam(1, 0), createMatchTeam(2, 1)],
      }),
      createMatch(2, {
        stage: PLACEMENT,
        group: 5,
        teams: [createMatchTeam(3, 0), createMatchTeam(4, 1)],
      }),
      createMatch(3, {
        stage: BRACKET,
        group: 3,
        teams: [createMatchTeam(5, 0), createMatchTeam(6, 1)],
      }),
    ]

    expect(placementPlaces(3, matches)).toEqual({ from: 3, to: 4 })
  })
})

describe('matchLabel', () => {
  const { BRACKET, LOSERS, PLACEMENT, GROUP, GRAND_FINAL, THIRD_PLACE } =
    TournamentMatchStage

  it('should count the rounds of the stage of the match', () => {
    const matches = [
      createMatch(1, { stage: BRACKET, round: 1 }),
      createMatch(2, { stage: BRACKET, round: 2 }),
      createMatch(3, { stage: BRACKET, round: 3 }),
      createMatch(4, { stage: THIRD_PLACE, round: 9 }),
    ]

    expect(matchLabel(matches[1], matches)).toEqual({
      key: `${stages}.semiFinal`,
    })
    expect(matchLabel(matches[2], matches)).toEqual({ key: `${stages}.final` })
  })

  it('should call the last round of the bracket the winners final when a grand final follows it', () => {
    const matches = [
      createMatch(1, { stage: BRACKET, round: 1 }),
      createMatch(2, { stage: BRACKET, round: 2 }),
      createMatch(3, { stage: LOSERS, round: 1 }),
      createMatch(4, { stage: LOSERS, round: 2 }),
      createMatch(5, { stage: GRAND_FINAL, round: 1 }),
    ]

    expect(matchLabel(matches[0], matches)).toEqual({
      key: `${stages}.semiFinal`,
    })
    expect(matchLabel(matches[1], matches)).toEqual({
      key: `${stages}.winnersFinal`,
    })
    // without the heading of its bracket, the dialog names the losers bracket
    expect(matchLabel(matches[3], matches)).toEqual({
      key: `${stages}.losersRound`,
      params: { n: 2 },
    })
    expect(matchLabel(matches[4], matches)).toEqual({
      key: `${stages}.grandFinal`,
    })
  })

  it('should name the group of a group match', () => {
    const match = createMatch(1, { stage: GROUP, group: 2, round: 1 })

    expect(matchLabel(match, [match])).toEqual({
      key: `${stages}.group`,
      params: { name: 'B', n: 1 },
    })
  })

  it('should name the places a placement match plays for', () => {
    const matches = [
      createMatch(1, {
        stage: PLACEMENT,
        group: 5,
        teams: [createMatchTeam(1, 0), createMatchTeam(2, 1)],
      }),
      createMatch(2, {
        stage: PLACEMENT,
        group: 5,
        teams: [createMatchTeam(3, 0), createMatchTeam(4, 1)],
      }),
      // another bracket, its teams do not count
      createMatch(3, {
        stage: PLACEMENT,
        group: 3,
        teams: [createMatchTeam(5, 0), createMatchTeam(6, 1)],
      }),
    ]

    expect(matchLabel(matches[0], matches)).toEqual({
      key: `${stages}.places`,
      params: { from: 5, to: 8 },
    })
  })
})

describe('settingsSummary', () => {
  const settings = (
    mode: TournamentMode,
    values: Parameters<typeof toServedTournamentSettings>[1] = {},
  ) => toServedTournamentSettings(mode, values)

  const summary = (
    mode: TournamentMode,
    values: Parameters<typeof toServedTournamentSettings>[1] = {},
    teamSize = 1,
  ): TournamentLabel[] =>
    settingsSummary(mode, settings(mode, values), teamSize)

  it('should start with the team size', () => {
    expect(summary(TournamentMode.DOUBLE_ELIMINATION, {}, 5)[0]).toEqual({
      key: `${settingsKey}.teamSize`,
      params: { n: 5 },
    })
  })

  describe('elimination', () => {
    it.each([
      TournamentMode.SINGLE_ELIMINATION,
      TournamentMode.PLACEMENT_ELIMINATION,
    ])('should only name the team size of a plain %s', (mode) => {
      expect(summary(mode)).toEqual([
        { key: `${settingsKey}.teamSize`, params: { n: 1 } },
      ])
    })

    it('should name the match size, the teams that advance and the best of', () => {
      expect(
        summary(TournamentMode.SINGLE_ELIMINATION, {
          matchSize: 4,
          advancePerMatch: 2,
          bestOf: 3,
        }),
      ).toEqual([
        { key: `${settingsKey}.teamSize`, params: { n: 1 } },
        { key: `${settingsKey}.matchSize`, params: { size: 4, advance: 2 } },
        { key: `${settingsKey}.bestOf`, params: { n: 3 } },
      ])
    })

    it('should word a match of which one team advances', () => {
      expect(
        summary(TournamentMode.PLACEMENT_ELIMINATION, { matchSize: 4 }),
      ).toContainEqual({
        key: `${settingsKey}.matchSizeOneAdvances`,
        params: { size: 4 },
      })
    })

    it('should name the third place match', () => {
      expect(
        summary(TournamentMode.SINGLE_ELIMINATION, { thirdPlaceMatch: true }),
      ).toContainEqual({ key: `${settingsKey}.thirdPlaceMatch` })
    })
  })

  describe('swiss', () => {
    it('should name neither rounds that follow the teams nor a missing top cut', () => {
      expect(summary(TournamentMode.SWISS)).toEqual([
        { key: `${settingsKey}.teamSize`, params: { n: 1 } },
      ])
    })

    it('should name the rounds, the best of and the top cut', () => {
      expect(
        summary(TournamentMode.SWISS, { rounds: 5, bestOf: 3, topCut: 4 }),
      ).toEqual([
        { key: `${settingsKey}.teamSize`, params: { n: 1 } },
        { key: `${settingsKey}.rounds`, params: { n: 5 } },
        { key: `${settingsKey}.bestOf`, params: { n: 3 } },
        { key: `${settingsKey}.topCut`, params: { n: 4 } },
      ])
    })
  })

  describe('double elimination', () => {
    it('should name the best of only when it is more than one', () => {
      expect(summary(TournamentMode.DOUBLE_ELIMINATION)).toEqual([
        { key: `${settingsKey}.teamSize`, params: { n: 1 } },
      ])
      expect(
        summary(TournamentMode.DOUBLE_ELIMINATION, { bestOf: 5 }),
      ).toContainEqual({ key: `${settingsKey}.bestOf`, params: { n: 5 } })
    })
  })

  describe('groups and playoffs', () => {
    it('should name the groups, the teams that advance and the points', () => {
      expect(summary(TournamentMode.GROUPS_PLAYOFFS)).toEqual([
        { key: `${settingsKey}.teamSize`, params: { n: 1 } },
        { key: `${settingsKey}.groupCount`, params: { n: 2 } },
        { key: `${settingsKey}.advancePerGroup`, params: { n: 2 } },
        {
          key: `${settingsKey}.points`,
          params: { win: 3, draw: 1, loss: 0 },
        },
      ])
    })

    it('should add the best of and the third place match', () => {
      expect(
        summary(TournamentMode.GROUPS_PLAYOFFS, {
          groupCount: 4,
          advancePerGroup: 1,
          pointsWin: 2,
          pointsDraw: 0,
          bestOf: 3,
          thirdPlaceMatch: true,
        }),
      ).toEqual([
        { key: `${settingsKey}.teamSize`, params: { n: 1 } },
        { key: `${settingsKey}.groupCount`, params: { n: 4 } },
        { key: `${settingsKey}.advancePerGroup`, params: { n: 1 } },
        {
          key: `${settingsKey}.points`,
          params: { win: 2, draw: 0, loss: 0 },
        },
        { key: `${settingsKey}.bestOf`, params: { n: 3 } },
        { key: `${settingsKey}.thirdPlaceMatch` },
      ])
    })
  })

  describe('round robin', () => {
    it('should name the points and the best of', () => {
      expect(summary(TournamentMode.ROUND_ROBIN, { bestOf: 2 }, 3)).toEqual([
        { key: `${settingsKey}.teamSize`, params: { n: 3 } },
        {
          key: `${settingsKey}.points`,
          params: { win: 3, draw: 1, loss: 0 },
        },
        { key: `${settingsKey}.bestOf`, params: { n: 2 } },
      ])
    })
  })

  describe('free-for-all', () => {
    it('should name the rounds, the heat of everyone and the points per rank', () => {
      expect(summary(TournamentMode.FFA_RANK_POINTS)).toEqual([
        { key: `${settingsKey}.teamSize`, params: { n: 1 } },
        { key: `${settingsKey}.rounds`, params: { n: 3 } },
        { key: `${settingsKey}.everyoneInOneMatch` },
        {
          key: `${settingsKey}.pointsPerRank`,
          params: { points: '10, 8, 6, 5, 4, 3, 2, 1' },
        },
      ])
    })

    it('should name the size of the heats and the chosen points', () => {
      expect(
        summary(TournamentMode.FFA_RANK_POINTS, {
          rounds: 5,
          matchSize: 4,
          pointsPerRank: [5, 3, 1],
        }),
      ).toEqual([
        { key: `${settingsKey}.teamSize`, params: { n: 1 } },
        { key: `${settingsKey}.rounds`, params: { n: 5 } },
        { key: `${settingsKey}.ffaMatchSize`, params: { size: 4 } },
        { key: `${settingsKey}.pointsPerRank`, params: { points: '5, 3, 1' } },
      ])
    })

    it('should say that the score of the game counts', () => {
      expect(summary(TournamentMode.FFA_SCORE, { matchSize: 8 })).toEqual([
        { key: `${settingsKey}.teamSize`, params: { n: 1 } },
        { key: `${settingsKey}.rounds`, params: { n: 3 } },
        { key: `${settingsKey}.ffaMatchSize`, params: { size: 8 } },
        { key: `${settingsKey}.inGameScore` },
      ])
    })
  })
})

describe('isDrawnMatch', () => {
  const done = (teams: ReturnType<typeof createMatchTeam>[]) =>
    createMatch(1, { status: TournamentMatchStatus.DONE, teams })

  it.each([
    [
      'every team placed first',
      [createMatchTeam(1, 0, { rank: 1 }), createMatchTeam(2, 1, { rank: 1 })],
      true,
    ],
    [
      'every team on the same score',
      [
        createMatchTeam(1, 0, { score: 2 }),
        createMatchTeam(2, 1, { score: 2 }),
      ],
      true,
    ],
    [
      'a winner by score',
      [
        createMatchTeam(1, 0, { score: 2 }),
        createMatchTeam(2, 1, { score: 1 }),
      ],
      false,
    ],
    [
      'a heat with two of three teams placed first',
      [
        createMatchTeam(1, 0, { rank: 1 }),
        createMatchTeam(2, 1, { rank: 1 }),
        createMatchTeam(3, 2, { rank: 3 }),
      ],
      false,
    ],
    ['a single team', [createMatchTeam(1, 0, { rank: 1 })], false],
  ])('should tell %s', (_, teams, isDraw) => {
    expect(isDrawnMatch(done(teams))).toBe(isDraw)
  })

  it('should tell no draw before the match is done', () => {
    expect(
      isDrawnMatch(
        createMatch(1, {
          status: TournamentMatchStatus.READY,
          teams: [
            createMatchTeam(1, 0, { score: 0 }),
            createMatchTeam(2, 1, { score: 0 }),
          ],
        }),
      ),
    ).toBe(false)
  })
})

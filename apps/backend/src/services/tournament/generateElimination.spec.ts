import { describe, expect, it } from 'vitest'
import {
  TournamentMatchStage,
  TournamentMatchStatus,
} from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import {
  addThirdPlaceMatch,
  generateElimination,
  type EliminationOptions,
} from './generateElimination'
import { newMatchKey } from './matchKey'
import type { EngineMatch } from './types'

// Team id = 100 + seed, so seed 1 is id 101
const seeds = (count: number) =>
  Array.from({ length: count }, (_, index) => 101 + index)

const generate = (
  teamCount: number,
  options: Partial<EliminationOptions> = {},
) =>
  generateElimination({
    teamIds: seeds(teamCount),
    matchSize: 2,
    advancePerMatch: 1,
    stage: TournamentMatchStage.BRACKET,
    group: null,
    placeFrom: 1,
    ...options,
  })

const round = (matches: EngineMatch[], number: number) =>
  matches
    .filter((match) => match.round === number)
    .sort((a, b) => a.position - b.position)

const teamsBySlot = (match: EngineMatch) =>
  [...match.teams].sort((a, b) => a.slot - b.slot).map((team) => team.teamId)

describe('generateElimination', () => {
  describe('8 teams 1v1', () => {
    const matches = generate(8)

    it('creates 7 matches in rounds of 4, 2 and 1', () => {
      expect(matches).toHaveLength(7)
      expect(round(matches, 1)).toHaveLength(4)
      expect(round(matches, 2)).toHaveLength(2)
      expect(round(matches, 3)).toHaveLength(1)
    })

    it('puts the seeds into the first round so that the strongest meet last', () => {
      expect(round(matches, 1).map(teamsBySlot)).toEqual([
        [101, 108],
        [104, 105],
        [102, 107],
        [103, 106],
      ])
    })

    it('gives every team the slot of its row in the deal', () => {
      const [first] = round(matches, 1)

      expect(first.teams).toEqual([
        { teamId: 101, slot: 0, score: null, rank: null },
        { teamId: 108, slot: 1, score: null, rank: null },
      ])
    })

    it('links every match to its slot in the next round', () => {
      const [, , , last] = round(matches, 1)
      const [firstSemi, secondSemi] = round(matches, 2)
      const [final] = round(matches, 3)

      expect(last.nextKey).toBe(secondSemi.key)
      expect(last.nextSlot).toBe(1)
      expect(round(matches, 1)[0].nextKey).toBe(firstSemi.key)
      expect(round(matches, 1)[0].nextSlot).toBe(0)
      expect(round(matches, 1)[1].nextKey).toBe(firstSemi.key)
      expect(round(matches, 1)[1].nextSlot).toBe(1)
      expect(firstSemi.nextKey).toBe(final.key)
      expect(firstSemi.nextSlot).toBe(0)
      expect(secondSemi.nextSlot).toBe(1)
      expect(final.nextKey).toBeNull()
      expect(final.nextSlot).toBeNull()
    })

    it('numbers the places a round decides', () => {
      expect(round(matches, 3)[0].placeFrom).toBe(1)
      expect(round(matches, 2).map((match) => match.placeFrom)).toEqual([3, 3])
      expect(round(matches, 1).map((match) => match.placeFrom)).toEqual([
        5, 5, 5, 5,
      ])
    })

    it('leaves every match pending and keys it with newMatchKey', () => {
      matches.forEach((match) => {
        expect(match.status).toBe(TournamentMatchStatus.PENDING)
        expect(match.isBye).toBe(false)
        expect(match.stage).toBe(TournamentMatchStage.BRACKET)
        expect(match.group).toBeNull()
        expect(match.loserNextKey).toBeNull()
        expect(match.loserNextSlot).toBeNull()
        expect(match.reportedByTeamId).toBeNull()
        expect(match.key).toBe(
          newMatchKey(
            TournamentMatchStage.BRACKET,
            null,
            match.round,
            match.position,
          ),
        )
      })
    })
  })

  it('leaves the seats of missing teams empty with 5 teams 1v1', () => {
    const matches = generate(5)

    expect(round(matches, 1).map(teamsBySlot)).toEqual([
      [101],
      [104, 105],
      [102],
      [103],
    ])
    expect(round(matches, 1)[0].teams[0].slot).toBe(0)
    expect(round(matches, 1)[2].teams[0].slot).toBe(0)
  })

  describe('16 teams in matches of 4, two advance', () => {
    const matches = generate(16, { matchSize: 4, advancePerMatch: 2 })

    it('creates rounds of 4, 2 and 1 matches', () => {
      expect(round(matches, 1)).toHaveLength(4)
      expect(round(matches, 2)).toHaveLength(2)
      expect(round(matches, 3)).toHaveLength(1)
    })

    it('deals the seeds over the matches', () => {
      expect(round(matches, 1).map(teamsBySlot)).toEqual([
        [101, 108, 109, 116],
        [104, 105, 112, 113],
        [102, 107, 110, 115],
        [103, 106, 111, 114],
      ])
    })

    it('links the winners to slots that are advancePerMatch apart', () => {
      const [, secondSemi] = round(matches, 2)
      const last = round(matches, 1)[3]

      expect(last.nextKey).toBe(secondSemi.key)
      expect(last.nextSlot).toBe(2)
      expect(round(matches, 1)[2].nextKey).toBe(secondSemi.key)
      expect(round(matches, 1)[2].nextSlot).toBe(0)
    })

    it('numbers the places by matchSize', () => {
      expect(round(matches, 3)[0].placeFrom).toBe(1)
      expect(round(matches, 2).map((match) => match.placeFrom)).toEqual([5, 5])
      expect(round(matches, 1).map((match) => match.placeFrom)).toEqual([
        9, 9, 9, 9,
      ])
    })
  })

  it('needs two rounds for 5 teams in matches of 4, two advance', () => {
    const matches = generate(5, { matchSize: 4, advancePerMatch: 2 })

    expect(round(matches, 1)).toHaveLength(2)
    expect(round(matches, 2)).toHaveLength(1)
    expect(matches).toHaveLength(3)
    expect(round(matches, 1).map(teamsBySlot)).toEqual([
      [101, 104, 105],
      [102, 103],
    ])
  })

  it('plays 3 teams in one match of 4, one advances', () => {
    const matches = generate(3, { matchSize: 4, advancePerMatch: 1 })

    expect(matches).toHaveLength(1)
    expect(teamsBySlot(matches[0])).toEqual([101, 102, 103])
    expect(matches[0].placeFrom).toBe(1)
    expect(matches[0].nextKey).toBeNull()
  })

  it('holds a single team in one match', () => {
    const matches = generate(1)

    expect(matches).toHaveLength(1)
    expect(teamsBySlot(matches[0])).toEqual([101])
  })

  it('shifts every place by the placeFrom option', () => {
    const matches = generate(8, { placeFrom: 5 })

    expect(round(matches, 3)[0].placeFrom).toBe(5)
    expect(round(matches, 2)[0].placeFrom).toBe(7)
    expect(round(matches, 1)[0].placeFrom).toBe(9)
  })

  it('uses the stage and group it is given', () => {
    const matches = generate(4, {
      stage: TournamentMatchStage.PLAYOFFS,
      group: 2,
    })

    matches.forEach((match) => {
      expect(match.stage).toBe(TournamentMatchStage.PLAYOFFS)
      expect(match.group).toBe(2)
      expect(match.key).toBe(
        newMatchKey(
          TournamentMatchStage.PLAYOFFS,
          2,
          match.round,
          match.position,
        ),
      )
    })
  })
})

describe('addThirdPlaceMatch', () => {
  it('links the losers of the semi finals to a third place match', () => {
    const bracket = generate(4)
    const matches = addThirdPlaceMatch(bracket, 1)
    const thirdPlace = matches.find(
      (match) => match.stage === TournamentMatchStage.THIRD_PLACE,
    )
    const semiFinals = round(
      matches.filter((match) => match.stage === TournamentMatchStage.BRACKET),
      1,
    )

    expect(matches).toHaveLength(bracket.length + 1)
    expect(thirdPlace).toMatchObject({
      round: 1,
      position: 0,
      group: null,
      placeFrom: 3,
      status: TournamentMatchStatus.PENDING,
      nextKey: null,
      teams: [],
    })
    expect(semiFinals.map((match) => match.loserNextKey)).toEqual([
      thirdPlace?.key,
      thirdPlace?.key,
    ])
    expect(semiFinals.map((match) => match.loserNextSlot)).toEqual([0, 1])
    expect(thirdPlace?.key).toBe(
      newMatchKey(TournamentMatchStage.THIRD_PLACE, null, 1, 0),
    )
  })

  it('keeps the other matches of the bracket untouched', () => {
    const bracket = generate(8)
    const matches = addThirdPlaceMatch(bracket, 1)

    expect(
      matches
        .filter(
          (match) =>
            match.round !== 2 && match.stage === TournamentMatchStage.BRACKET,
        )
        .every((match) => match.loserNextKey === null),
    ).toBe(true)
  })

  it('takes the group of the bracket and places after the final', () => {
    const bracket = generate(4, {
      stage: TournamentMatchStage.PLAYOFFS,
      group: 3,
      placeFrom: 5,
    })
    const thirdPlace = addThirdPlaceMatch(bracket, 5).at(-1)

    expect(thirdPlace?.group).toBe(3)
    expect(thirdPlace?.placeFrom).toBe(7)
  })

  it('adds nothing to a bracket without semi finals', () => {
    const bracket = generate(2)
    const matches = addThirdPlaceMatch(bracket, 1)

    expect(matches).toEqual(bracket)
    expect(matches).not.toBe(bracket)
    expect(
      matches.some((match) => match.stage === TournamentMatchStage.THIRD_PLACE),
    ).toBe(false)
    expect(matches.every((match) => match.loserNextKey === null)).toBe(true)
  })
})

import { describe, expect, it } from 'vitest'
import {
  TournamentMatchStage,
  TournamentMatchStatus,
} from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import { generateRoundRobin } from './generateRoundRobin'
import { newMatchKey } from './matchKey'
import type { EngineMatch } from './types'

// Team id = 100 + seed, so seed 1 is id 101
const seeds = (count: number) =>
  Array.from({ length: count }, (_, index) => 101 + index)

const generate = (teamCount: number) =>
  generateRoundRobin(seeds(teamCount), TournamentMatchStage.ROUND, null)

const round = (matches: EngineMatch[], number: number) =>
  matches
    .filter((match) => match.round === number)
    .sort((a, b) => a.position - b.position)

const teamsBySlot = (match: EngineMatch) =>
  [...match.teams].sort((a, b) => a.slot - b.slot).map((team) => team.teamId)

const pairKeys = (matches: EngineMatch[]) =>
  matches.map((match) => teamsBySlot(match).sort().join('-')).sort()

describe('generateRoundRobin', () => {
  describe('4 teams', () => {
    const matches = generate(4)

    it('creates 3 rounds of 2 matches', () => {
      expect(matches).toHaveLength(6)

      for (const number of [1, 2, 3]) {
        expect(round(matches, number)).toHaveLength(2)
      }
    })

    it('lets every pair meet exactly once', () => {
      expect(pairKeys(matches)).toEqual([
        '101-102',
        '101-103',
        '101-104',
        '102-103',
        '102-104',
        '103-104',
      ])
    })

    it('lets no team play twice in a round', () => {
      for (const number of [1, 2, 3]) {
        const teamIds = round(matches, number).flatMap(teamsBySlot)

        expect(new Set(teamIds).size).toBe(4)
      }
    })

    it('pairs the circle method in order', () => {
      expect(round(matches, 1).map(teamsBySlot)).toEqual([
        [101, 104],
        [102, 103],
      ])
      expect(round(matches, 2).map(teamsBySlot)).toEqual([
        [101, 103],
        [104, 102],
      ])
      expect(round(matches, 3).map(teamsBySlot)).toEqual([
        [101, 102],
        [103, 104],
      ])
    })

    it('numbers the positions of a round from 0', () => {
      expect(round(matches, 1).map((match) => match.position)).toEqual([0, 1])
    })

    it('creates unlinked pending matches without a place', () => {
      for (const match of matches) {
        expect(match).toMatchObject({
          stage: TournamentMatchStage.ROUND,
          group: null,
          status: TournamentMatchStatus.PENDING,
          isBye: false,
          nextKey: null,
          nextSlot: null,
          loserNextKey: null,
          loserNextSlot: null,
          placeFrom: null,
          reportedByTeamId: null,
        })
        expect(match.key).toBe(
          newMatchKey(match.stage, match.group, match.round, match.position),
        )
        expect(match.teams.map((team) => team.slot)).toEqual([0, 1])
        expect(
          match.teams.every(
            (team) => team.score === null && team.rank === null,
          ),
        ).toBe(true)
      }
    })
  })

  describe('5 teams', () => {
    const matches = generate(5)

    it('creates 5 rounds of 2 matches', () => {
      expect(matches).toHaveLength(10)

      for (const number of [1, 2, 3, 4, 5]) {
        expect(round(matches, number)).toHaveLength(2)
      }
    })

    it('lets every pair meet exactly once', () => {
      const pairs = pairKeys(matches)

      expect(pairs).toHaveLength(10)
      expect(new Set(pairs).size).toBe(10)
    })

    it('lets every team sit out exactly one round', () => {
      const sitOuts = seeds(5).map(
        (teamId) =>
          [1, 2, 3, 4, 5].filter(
            (number) =>
              !round(matches, number).flatMap(teamsBySlot).includes(teamId),
          ).length,
      )

      expect(sitOuts).toEqual([1, 1, 1, 1, 1])
    })
  })

  it('plays 1 match for 2 teams', () => {
    const matches = generate(2)

    expect(matches).toHaveLength(1)
    expect(teamsBySlot(matches[0])).toEqual([101, 102])
  })

  it('plays 3 rounds of 1 match for 3 teams', () => {
    const matches = generate(3)

    expect(matches).toHaveLength(3)
    expect(matches.map((match) => match.round)).toEqual([1, 2, 3])
    expect(new Set(pairKeys(matches)).size).toBe(3)
  })

  it('creates every pair once for any team count', () => {
    for (let count = 2; count <= 12; count += 1) {
      const matches = generate(count)
      const pairs = pairKeys(matches)

      expect(pairs).toHaveLength((count * (count - 1)) / 2)
      expect(new Set(pairs).size).toBe(pairs.length)
    }
  })

  it('keeps the group and stage of a group', () => {
    const matches = generateRoundRobin(seeds(4), TournamentMatchStage.GROUP, 2)

    expect(matches).toHaveLength(6)

    for (const match of matches) {
      expect(match.stage).toBe(TournamentMatchStage.GROUP)
      expect(match.group).toBe(2)
      expect(match.key).toBe(
        newMatchKey(TournamentMatchStage.GROUP, 2, match.round, match.position),
      )
    }
  })

  it('creates no match for fewer than 2 teams', () => {
    expect(generate(0)).toEqual([])
    expect(generate(1)).toEqual([])
  })
})

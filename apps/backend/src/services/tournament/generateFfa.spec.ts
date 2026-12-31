import { describe, expect, it } from 'vitest'
import {
  TournamentMatchStage,
  TournamentMatchStatus,
} from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import { generateFfa } from './generateFfa'
import { newMatchKey } from './matchKey'
import type { EngineMatch } from './types'

// Team id = 100 + seed, so seed 1 is id 101
const seeds = (count: number) =>
  Array.from({ length: count }, (_, index) => 101 + index)

const round = (matches: EngineMatch[], number: number) =>
  matches
    .filter((match) => match.round === number)
    .sort((a, b) => a.position - b.position)

const teamsBySlot = (match: EngineMatch) =>
  [...match.teams].sort((a, b) => a.slot - b.slot).map((team) => team.teamId)

// The round as a string that is the same for the same split of the teams into heats
const partitionOf = (matches: EngineMatch[], number: number) =>
  round(matches, number)
    .map((match) => teamsBySlot(match).join(','))
    .sort()
    .join('|')

describe('generateFfa', () => {
  describe('6 teams, 3 rounds, everyone in one match', () => {
    const matches = generateFfa(seeds(6), 3, null)

    it('creates one match of all teams per round', () => {
      expect(matches).toHaveLength(3)
      expect(matches.map((match) => match.round)).toEqual([1, 2, 3])

      for (const match of matches) {
        expect(match.position).toBe(0)
        expect(teamsBySlot(match)).toEqual(seeds(6))
      }
    })

    it('creates unlinked pending matches of the round stage', () => {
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
        expect(
          match.teams.every(
            (team) => team.score === null && team.rank === null,
          ),
        ).toBe(true)
      }
    })
  })

  describe('8 teams, matches of 4', () => {
    const matches = generateFfa(seeds(8), 3, 4)

    it('splits the first round by seed order', () => {
      expect(round(matches, 1).map(teamsBySlot)).toEqual([
        [101, 103, 105, 107],
        [102, 104, 106, 108],
      ])
    })

    it('mixes the heats of the second round', () => {
      expect(round(matches, 2).map(teamsBySlot)).toEqual([
        [101, 104, 105, 108],
        [102, 103, 106, 107],
      ])
    })

    it('recomposes the heats again in the third round', () => {
      expect(round(matches, 3).map(teamsBySlot)).toEqual([
        [101, 103, 106, 108],
        [102, 104, 105, 107],
      ])
    })

    it('numbers the heats of a round from 0', () => {
      expect(round(matches, 1).map((match) => match.position)).toEqual([0, 1])
    })

    it('lets every team play once per round', () => {
      for (const number of [1, 2, 3]) {
        const teamIds = round(matches, number).flatMap(teamsBySlot)

        expect(teamIds.sort()).toEqual(seeds(8))
      }
    })
  })

  it('creates no match for fewer than 2 teams', () => {
    expect(generateFfa([], 3, null)).toEqual([])
    expect(generateFfa([101], 3, null)).toEqual([])
    expect(generateFfa([101], 3, 2)).toEqual([])
  })

  it('plays one heat of 3 for 3 teams with matches of 2', () => {
    const matches = generateFfa(seeds(3), 2, 2)

    expect(matches).toHaveLength(2)

    for (const match of matches) {
      expect(match.position).toBe(0)
      expect(teamsBySlot(match)).toEqual(seeds(3))
    }
  })

  it('never leaves a heat with a single team', () => {
    for (let teamCount = 2; teamCount <= 20; teamCount += 1) {
      for (const matchSize of [null, 2, 3, 4, 5, 8]) {
        const matches = generateFfa(seeds(teamCount), 4, matchSize)

        for (let number = 1; number <= 4; number += 1) {
          const heats = round(matches, number)
          const teamIds = heats.flatMap(teamsBySlot)

          expect(teamIds.sort()).toEqual(seeds(teamCount))

          for (const heat of heats) {
            expect(heat.teams.length).toBeGreaterThanOrEqual(2)
          }
        }
      }
    }
  })

  it('lets no pair of teams share a heat in every round', () => {
    // 12 teams in matches of 4
    const matches = generateFfa(seeds(12), 3, 4)
    const heatsOf = [1, 2, 3].map((number) =>
      round(matches, number).map(teamsBySlot),
    )
    const together = (a: number, b: number, number: number) =>
      heatsOf[number].some((heat) => heat.includes(a) && heat.includes(b))

    for (const a of seeds(12)) {
      for (const b of seeds(12)) {
        if (a < b) {
          expect([0, 1, 2].every((number) => together(a, b, number))).toBe(
            false,
          )
        }
      }
    }
  })

  it('splits the teams differently in every round', () => {
    for (let teamCount = 8; teamCount <= 20; teamCount += 1) {
      for (const matchSize of [2, 3, 4, 5]) {
        const matches = generateFfa(seeds(teamCount), 3, matchSize)
        const partitions = [1, 2, 3].map((number) =>
          partitionOf(matches, number),
        )

        expect(new Set(partitions).size).toBe(3)

        for (const number of [1, 2, 3]) {
          const heats = round(matches, number)

          expect(heats.flatMap(teamsBySlot).sort()).toEqual(seeds(teamCount))

          for (const heat of heats) {
            expect(heat.teams.length).toBeGreaterThanOrEqual(2)
          }
        }
      }
    }
  })

  it('keeps every match within the match size', () => {
    const matches = generateFfa(seeds(10), 3, 4)

    // 10 teams in matches of 4 need 3 heats
    expect(round(matches, 1)).toHaveLength(3)

    for (const match of matches) {
      expect(match.teams.length).toBeLessThanOrEqual(4)
    }
  })
})

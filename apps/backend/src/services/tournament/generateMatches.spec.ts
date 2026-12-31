import { describe, expect, it } from 'vitest'
import {
  TournamentMatchStage,
  TournamentMatchStatus,
  TournamentMode,
} from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import {
  type ResolvedTournamentSettings,
  resolveTournamentSettings,
  type TournamentSettings,
} from '@repo/shared/src/api/gaming/tournaments/tournamentSettings'
import { ErrorCodes } from '../../fastify/errors/customErrors'
import { checkStart, generateMatches } from './generateMatches'
import type { EngineMatch } from './types'

// Team id = 100 + seed, so seed 1 is id 101
const seeds = (count: number) =>
  Array.from({ length: count }, (_, index) => 101 + index)

const settingsOf = (
  mode: TournamentMode,
  settings: TournamentSettings = {},
): ResolvedTournamentSettings => resolveTournamentSettings(mode, settings)

const generate = (
  mode: TournamentMode,
  teamCount: number,
  settings: TournamentSettings = {},
) => generateMatches(mode, settingsOf(mode, settings), seeds(teamCount))

const teamsBySlot = (match: EngineMatch) =>
  [...match.teams].sort((a, b) => a.slot - b.slot).map((team) => team.teamId)

const ofStage = (matches: EngineMatch[], stage: TournamentMatchStage) =>
  matches.filter((match) => match.stage === stage)

describe('generateMatches', () => {
  describe('singleElimination', () => {
    it('creates a bracket deciding the places from 1', () => {
      const matches = generate(TournamentMode.SINGLE_ELIMINATION, 8)

      expect(matches).toHaveLength(7)
      expect(
        matches.every((match) => match.stage === TournamentMatchStage.BRACKET),
      ).toBe(true)
      expect(matches.find((match) => match.round === 3)?.placeFrom).toBe(1)
    })

    it('adds a third place match when asked for', () => {
      const matches = generate(TournamentMode.SINGLE_ELIMINATION, 8, {
        thirdPlaceMatch: true,
      })

      expect(matches).toHaveLength(8)

      const thirdPlace = ofStage(matches, TournamentMatchStage.THIRD_PLACE)

      expect(thirdPlace).toHaveLength(1)
      expect(thirdPlace[0].placeFrom).toBe(3)
    })

    it('adds no third place match unless asked for', () => {
      const matches = generate(TournamentMode.SINGLE_ELIMINATION, 8)

      expect(ofStage(matches, TournamentMatchStage.THIRD_PLACE)).toEqual([])
    })

    it('skips the third place match of a bracket with a single round', () => {
      const matches = generate(TournamentMode.SINGLE_ELIMINATION, 2, {
        thirdPlaceMatch: true,
      })

      expect(matches).toHaveLength(1)
      expect(ofStage(matches, TournamentMatchStage.THIRD_PLACE)).toEqual([])
    })

    it('plays matches of more teams', () => {
      const matches = generate(TournamentMode.SINGLE_ELIMINATION, 8, {
        matchSize: 4,
        advancePerMatch: 2,
      })

      // 2 first round matches of 4 and a final
      expect(matches).toHaveLength(3)
      expect(teamsBySlot(matches[0])).toHaveLength(4)
    })
  })

  describe('placementElimination', () => {
    it('creates only the main bracket', () => {
      const matches = generate(TournamentMode.PLACEMENT_ELIMINATION, 8)

      expect(matches).toHaveLength(7)
      expect(
        matches.every((match) => match.stage === TournamentMatchStage.BRACKET),
      ).toBe(true)
    })
  })

  describe('doubleElimination', () => {
    it('creates winners, losers and the grand final', () => {
      const matches = generate(TournamentMode.DOUBLE_ELIMINATION, 4)

      expect(ofStage(matches, TournamentMatchStage.BRACKET)).toHaveLength(3)
      expect(ofStage(matches, TournamentMatchStage.LOSERS)).toHaveLength(2)
      expect(ofStage(matches, TournamentMatchStage.GRAND_FINAL)).toHaveLength(1)
    })
  })

  describe('groupsPlayoffs', () => {
    const matches = generate(TournamentMode.GROUPS_PLAYOFFS, 8, {
      groupCount: 2,
    })

    const groupTeams = (group: number) =>
      [
        ...new Set(
          matches
            .filter((match) => match.group === group)
            .flatMap((match) => match.teams.map((team) => team.teamId)),
        ),
      ].sort()

    it('deals the seeds over the groups back and forth', () => {
      expect(groupTeams(1)).toEqual([101, 104, 105, 108])
      expect(groupTeams(2)).toEqual([102, 103, 106, 107])
    })

    it('plays every group as a round robin of the group stage', () => {
      expect(matches).toHaveLength(12)
      expect(
        matches.every((match) => match.stage === TournamentMatchStage.GROUP),
      ).toBe(true)

      for (const group of [1, 2]) {
        expect(matches.filter((match) => match.group === group)).toHaveLength(6)
      }
    })

    it('numbers the groups from 1', () => {
      expect(matches.some((match) => match.group === 0)).toBe(false)
      expect(matches.some((match) => match.group === null)).toBe(false)
    })

    it('gives every match of a group its own key', () => {
      expect(new Set(matches.map((match) => match.key)).size).toBe(12)
    })
  })

  describe('FFA modes', () => {
    it('generates the rounds of ffaRankPoints', () => {
      const matches = generate(TournamentMode.FFA_RANK_POINTS, 6, {
        rounds: 4,
      })

      expect(matches).toHaveLength(4)
      expect(teamsBySlot(matches[0])).toEqual(seeds(6))
      expect(
        matches.every((match) => match.stage === TournamentMatchStage.ROUND),
      ).toBe(true)
    })

    it('splits ffaScore into matches of the match size', () => {
      const matches = generate(TournamentMode.FFA_SCORE, 8, {
        rounds: 2,
        matchSize: 4,
      })

      expect(matches).toHaveLength(4)
      expect(teamsBySlot(matches[0])).toEqual([101, 103, 105, 107])
    })
  })

  describe('roundRobin', () => {
    it('creates every pair once in the round stage', () => {
      const matches = generate(TournamentMode.ROUND_ROBIN, 4)

      expect(matches).toHaveLength(6)
      expect(
        matches.every(
          (match) =>
            match.stage === TournamentMatchStage.ROUND && match.group === null,
        ),
      ).toBe(true)
    })
  })
})

describe('swiss', () => {
  it('starts with round 1 alone, ready to play', () => {
    const matches = generate(TournamentMode.SWISS, 6)

    expect(matches).toHaveLength(3)
    expect(
      matches.every(
        (match) =>
          match.stage === TournamentMatchStage.ROUND &&
          match.round === 1 &&
          match.status === TournamentMatchStatus.READY,
      ),
    ).toBe(true)
    expect(matches.map(teamsBySlot)).toEqual([
      [101, 104],
      [102, 105],
      [103, 106],
    ])
  })

  it('keeps the bye of round 1 done', () => {
    const matches = generate(TournamentMode.SWISS, 5)
    const byes = matches.filter((match) => match.isBye)

    expect(byes.map(teamsBySlot)).toEqual([[105]])
    expect(byes.at(0)?.status).toBe(TournamentMatchStatus.DONE)
  })
})

describe('checkStart', () => {
  it('refuses fewer than 2 teams in every mode', () => {
    for (const mode of Object.values(TournamentMode)) {
      expect(checkStart(mode, settingsOf(mode), 0)).toBe(
        ErrorCodes.tournamentNotEnoughTeams,
      )
      expect(checkStart(mode, settingsOf(mode), 1)).toBe(
        ErrorCodes.tournamentNotEnoughTeams,
      )
    }
  })

  it('accepts 2 teams in the modes without groups', () => {
    for (const mode of Object.values(TournamentMode)) {
      if (mode !== TournamentMode.GROUPS_PLAYOFFS) {
        expect(checkStart(mode, settingsOf(mode), 2)).toBeNull()
      }
    }
  })

  describe('swiss', () => {
    it('refuses more rounds than teams minus one', () => {
      expect(
        checkStart(
          TournamentMode.SWISS,
          settingsOf(TournamentMode.SWISS, { rounds: 4 }),
          4,
        ),
      ).toBe(ErrorCodes.tournamentSettingsInvalid)
    })

    it('accepts as many rounds as teams minus one', () => {
      expect(
        checkStart(
          TournamentMode.SWISS,
          settingsOf(TournamentMode.SWISS, { rounds: 3 }),
          4,
        ),
      ).toBeNull()
    })

    it('refuses a top cut of more teams than play', () => {
      expect(
        checkStart(
          TournamentMode.SWISS,
          settingsOf(TournamentMode.SWISS, { topCut: 4 }),
          3,
        ),
      ).toBe(ErrorCodes.tournamentSettingsInvalid)
      expect(
        checkStart(
          TournamentMode.SWISS,
          settingsOf(TournamentMode.SWISS, { topCut: 4 }),
          4,
        ),
      ).toBeNull()
    })
  })

  describe('groupsPlayoffs', () => {
    const settings = settingsOf(TournamentMode.GROUPS_PLAYOFFS, {
      groupCount: 2,
      advancePerGroup: 2,
    })

    it('refuses groups that would not eliminate anyone with a code of its own', () => {
      expect(checkStart(TournamentMode.GROUPS_PLAYOFFS, settings, 5)).toBe(
        ErrorCodes.tournamentNotEnoughTeamsForGroups,
      )
      expect(checkStart(TournamentMode.GROUPS_PLAYOFFS, settings, 2)).toBe(
        ErrorCodes.tournamentNotEnoughTeamsForGroups,
      )
    })

    it('refuses fewer than 2 teams as in every mode', () => {
      expect(checkStart(TournamentMode.GROUPS_PLAYOFFS, settings, 1)).toBe(
        ErrorCodes.tournamentNotEnoughTeams,
      )
    })

    it('accepts groups that eliminate someone', () => {
      expect(checkStart(TournamentMode.GROUPS_PLAYOFFS, settings, 6)).toBeNull()
    })
  })
})

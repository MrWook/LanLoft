import { describe, expect, it } from 'vitest'
import {
  TournamentMatchStage,
  TournamentMatchStatus,
} from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import { generateDoubleElimination } from './generateDoubleElimination'
import { newMatchKey } from './matchKey'
import type { EngineMatch } from './types'

// Team id = 100 + seed, so seed 1 is id 101
const seeds = (count: number) =>
  Array.from({ length: count }, (_, index) => 101 + index)

const stageOf = (matches: EngineMatch[], stage: TournamentMatchStage) =>
  matches.filter((match) => match.stage === stage)

const round = (
  matches: EngineMatch[],
  stage: TournamentMatchStage,
  number: number,
) =>
  stageOf(matches, stage)
    .filter((match) => match.round === number)
    .sort((a, b) => a.position - b.position)

const winnersKey = (roundNumber: number, position: number) =>
  newMatchKey(TournamentMatchStage.BRACKET, null, roundNumber, position)

const losersKey = (roundNumber: number, position: number) =>
  newMatchKey(TournamentMatchStage.LOSERS, null, roundNumber, position)

const grandFinalKey = newMatchKey(TournamentMatchStage.GRAND_FINAL, null, 1, 0)

describe('generateDoubleElimination', () => {
  describe('8 teams', () => {
    const matches = generateDoubleElimination(seeds(8))
    const winners = (number: number) =>
      round(matches, TournamentMatchStage.BRACKET, number)
    const losers = (number: number) =>
      round(matches, TournamentMatchStage.LOSERS, number)

    it('creates 7 winners, 6 losers and a grand final match', () => {
      expect(stageOf(matches, TournamentMatchStage.BRACKET)).toHaveLength(7)
      expect(stageOf(matches, TournamentMatchStage.LOSERS)).toHaveLength(6)
      expect(stageOf(matches, TournamentMatchStage.GRAND_FINAL)).toHaveLength(1)
      expect(matches).toHaveLength(14)
    })

    it('builds the losers bracket in rounds of 2, 2, 1 and 1', () => {
      expect([1, 2, 3, 4].map((number) => losers(number).length)).toEqual([
        2, 2, 1, 1,
      ])
      expect(losers(5)).toHaveLength(0)
    })

    it('numbers the places a losers round decides', () => {
      expect([1, 2, 3, 4].map((number) => losers(number)[0].placeFrom)).toEqual(
        [7, 5, 4, 3],
      )
    })

    it('lets the grand final decide place 1 and nobody leave the winners bracket', () => {
      const [grandFinal] = stageOf(matches, TournamentMatchStage.GRAND_FINAL)

      expect(grandFinal.key).toBe(grandFinalKey)
      expect(grandFinal.round).toBe(1)
      expect(grandFinal.position).toBe(0)
      expect(grandFinal.group).toBeNull()
      expect(grandFinal.placeFrom).toBe(1)
      expect(grandFinal.nextKey).toBeNull()
      expect(grandFinal.loserNextKey).toBeNull()
      stageOf(matches, TournamentMatchStage.BRACKET).forEach((match) => {
        expect(match.placeFrom).toBeNull()
      })
    })

    it('puts the seeds into the first winners round and nowhere else', () => {
      expect(
        winners(1).map((match) => match.teams.map((team) => team.teamId)),
      ).toEqual([
        [101, 108],
        [104, 105],
        [102, 107],
        [103, 106],
      ])
      matches
        .filter(
          (match) =>
            match.stage !== TournamentMatchStage.BRACKET || match.round > 1,
        )
        .forEach((match) => {
          expect(match.teams).toEqual([])
        })
    })

    it('drops the losers of winners round 1 into losers round 1 pair by pair', () => {
      expect(
        winners(1).map((match) => [match.loserNextKey, match.loserNextSlot]),
      ).toEqual([
        [losersKey(1, 0), 0],
        [losersKey(1, 0), 1],
        [losersKey(1, 1), 0],
        [losersKey(1, 1), 1],
      ])
    })

    it('drops the losers of winners round 2 into slot 1 of losers round 2, reversed', () => {
      expect(
        winners(2).map((match) => [match.loserNextKey, match.loserNextSlot]),
      ).toEqual([
        [losersKey(2, 1), 1],
        [losersKey(2, 0), 1],
      ])
    })

    it('drops the loser of the winners final into the last losers round and sends the winner to the grand final', () => {
      const [final] = winners(3)

      expect(final.loserNextKey).toBe(losersKey(4, 0))
      expect(final.loserNextSlot).toBe(1)
      expect(final.nextKey).toBe(grandFinalKey)
      expect(final.nextSlot).toBe(0)
    })

    it('keeps the winners of winners rounds 1 and 2 moving on inside the winners bracket', () => {
      expect(
        winners(1).map((match) => [match.nextKey, match.nextSlot]),
      ).toEqual([
        [winnersKey(2, 0), 0],
        [winnersKey(2, 0), 1],
        [winnersKey(2, 1), 0],
        [winnersKey(2, 1), 1],
      ])
      expect(
        winners(2).map((match) => [match.nextKey, match.nextSlot]),
      ).toEqual([
        [winnersKey(3, 0), 0],
        [winnersKey(3, 0), 1],
      ])
    })

    it('moves the winner of an odd losers round to the same position in the next one, slot 0', () => {
      expect(losers(1).map((match) => [match.nextKey, match.nextSlot])).toEqual(
        [
          [losersKey(2, 0), 0],
          [losersKey(2, 1), 0],
        ],
      )
      expect(losers(3).map((match) => [match.nextKey, match.nextSlot])).toEqual(
        [[losersKey(4, 0), 0]],
      )
    })

    it('pairs the winners of an even losers round in the next round', () => {
      expect(losers(2).map((match) => [match.nextKey, match.nextSlot])).toEqual(
        [
          [losersKey(3, 0), 0],
          [losersKey(3, 0), 1],
        ],
      )
    })

    it('sends the winner of the last losers round to slot 1 of the grand final', () => {
      const [last] = losers(4)

      expect(last.nextKey).toBe(grandFinalKey)
      expect(last.nextSlot).toBe(1)
    })

    it('leaves every match pending, unreported and keyed with newMatchKey', () => {
      matches.forEach((match) => {
        expect(match.status).toBe(TournamentMatchStatus.PENDING)
        expect(match.isBye).toBe(false)
        expect(match.group).toBeNull()
        expect(match.reportedByTeamId).toBeNull()
        expect(match.key).toBe(
          newMatchKey(match.stage, null, match.round, match.position),
        )
      })
    })
  })

  describe('4 teams', () => {
    const matches = generateDoubleElimination(seeds(4))
    const losers = (number: number) =>
      round(matches, TournamentMatchStage.LOSERS, number)

    it('creates 3 winners matches, 2 losers matches and a grand final', () => {
      expect(stageOf(matches, TournamentMatchStage.BRACKET)).toHaveLength(3)
      expect(stageOf(matches, TournamentMatchStage.LOSERS)).toHaveLength(2)
      expect(stageOf(matches, TournamentMatchStage.GRAND_FINAL)).toHaveLength(1)
    })

    it('builds the losers bracket in two rounds of one match with the places 4 and 3', () => {
      expect(losers(1)).toHaveLength(1)
      expect(losers(2)).toHaveLength(1)
      expect(losers(3)).toHaveLength(0)
      expect(losers(1)[0].placeFrom).toBe(4)
      expect(losers(2)[0].placeFrom).toBe(3)
    })

    it('wires the winners losers into the losers bracket and its winner into the grand final', () => {
      const [first, second] = round(matches, TournamentMatchStage.BRACKET, 1)
      const [final] = round(matches, TournamentMatchStage.BRACKET, 2)

      expect([first.loserNextKey, first.loserNextSlot]).toEqual([
        losersKey(1, 0),
        0,
      ])
      expect([second.loserNextKey, second.loserNextSlot]).toEqual([
        losersKey(1, 0),
        1,
      ])
      expect([final.loserNextKey, final.loserNextSlot]).toEqual([
        losersKey(2, 0),
        1,
      ])
      expect([final.nextKey, final.nextSlot]).toEqual([grandFinalKey, 0])
      expect([losers(1)[0].nextKey, losers(1)[0].nextSlot]).toEqual([
        losersKey(2, 0),
        0,
      ])
      expect([losers(2)[0].nextKey, losers(2)[0].nextSlot]).toEqual([
        grandFinalKey,
        1,
      ])
    })
  })

  describe('2 teams', () => {
    const matches = generateDoubleElimination(seeds(2))

    it('has a winners final and a grand final, without losers matches', () => {
      expect(stageOf(matches, TournamentMatchStage.BRACKET)).toHaveLength(1)
      expect(stageOf(matches, TournamentMatchStage.LOSERS)).toHaveLength(0)
      expect(stageOf(matches, TournamentMatchStage.GRAND_FINAL)).toHaveLength(1)
      expect(matches).toHaveLength(2)
    })

    it('sends both the winner and the loser of the winners final to the grand final', () => {
      const [final] = stageOf(matches, TournamentMatchStage.BRACKET)

      expect(final.placeFrom).toBeNull()
      expect([final.nextKey, final.nextSlot]).toEqual([grandFinalKey, 0])
      expect([final.loserNextKey, final.loserNextSlot]).toEqual([
        grandFinalKey,
        1,
      ])
    })
  })

  describe('16 teams', () => {
    const matches = generateDoubleElimination(seeds(16))
    const losers = (number: number) =>
      round(matches, TournamentMatchStage.LOSERS, number)

    it('builds the losers bracket in rounds of 4, 4, 2, 2, 1 and 1', () => {
      expect([1, 2, 3, 4, 5, 6].map((number) => losers(number).length)).toEqual(
        [4, 4, 2, 2, 1, 1],
      )
      expect(losers(7)).toHaveLength(0)
    })

    it('numbers the places of the losers rounds', () => {
      expect(
        [1, 2, 3, 4, 5, 6].map((number) => losers(number)[0].placeFrom),
      ).toEqual([13, 9, 7, 5, 4, 3])
    })

    it('reverses the drop of winners round 2 and keeps the order of winners round 3', () => {
      const dropOf = (number: number) =>
        round(matches, TournamentMatchStage.BRACKET, number).map((match) => [
          match.loserNextKey,
          match.loserNextSlot,
        ])

      expect(dropOf(2)).toEqual([
        [losersKey(2, 3), 1],
        [losersKey(2, 2), 1],
        [losersKey(2, 1), 1],
        [losersKey(2, 0), 1],
      ])
      expect(dropOf(3)).toEqual([
        [losersKey(4, 0), 1],
        [losersKey(4, 1), 1],
      ])
      expect(dropOf(4)).toEqual([[losersKey(6, 0), 1]])
    })
  })

  describe('every team count', () => {
    const counts = Array.from({ length: 31 }, (_, index) => index + 2)

    it.each(counts)(
      'gives %i teams unique keys and links that fill every slot once',
      (count) => {
        const matches = generateDoubleElimination(seeds(count))
        const byKey = new Map(matches.map((match) => [match.key, match]))
        const feeds = new Map<string, number>()
        const feed = (key: string | null, slot: number | null) => {
          if (key !== null) {
            expect(byKey.has(key)).toBe(true)
            const target = `${key}#${slot}`
            feeds.set(target, (feeds.get(target) ?? 0) + 1)
          }
        }

        expect(byKey.size).toBe(matches.length)
        matches.forEach((match) => {
          feed(match.nextKey, match.nextSlot)
          feed(match.loserNextKey, match.loserNextSlot)
        })

        // A winners round 1 match gets its teams from the seeding, every other match from two links
        const linked = matches.filter(
          (match) =>
            !(
              match.stage === TournamentMatchStage.BRACKET && match.round === 1
            ),
        )

        linked.forEach((match) => {
          expect(feeds.get(`${match.key}#0`)).toBe(1)
          expect(feeds.get(`${match.key}#1`)).toBe(1)
        })
        expect(feeds.size).toBe(linked.length * 2)
      },
    )

    it.each(counts)(
      'lets %i teams give every non-final winners match a loserNextKey and no losers match one',
      (count) => {
        const matches = generateDoubleElimination(seeds(count))
        const winners = stageOf(matches, TournamentMatchStage.BRACKET)
        const lastRound = Math.max(...winners.map((match) => match.round))

        winners.forEach((match) => {
          if (match.round < lastRound) {
            expect(match.loserNextKey).not.toBeNull()
            expect(match.loserNextSlot).not.toBeNull()
          }
        })
        stageOf(matches, TournamentMatchStage.LOSERS).forEach((match) => {
          expect(match.loserNextKey).toBeNull()
          expect(match.loserNextSlot).toBeNull()
        })
      },
    )
  })
})

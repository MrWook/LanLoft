import { TournamentMatchStage } from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import { generateElimination } from './generateElimination'
import { createMatch, newMatchKey } from './matchKey'
import type { EngineMatch } from './types'

const losersKey = (round: number, position: number) =>
  newMatchKey(TournamentMatchStage.LOSERS, null, round, position)

// Builds every match of a double elimination bracket (at least 2 teams, seed order, best first), all of them pending:
// the winners bracket, the losers bracket the beaten teams drop into and the grand final.
export const generateDoubleElimination = (teamIds: number[]): EngineMatch[] => {
  // Nobody leaves the tournament in the winners bracket, a beaten team drops into the losers bracket
  const winners = generateElimination({
    teamIds,
    matchSize: 2,
    advancePerMatch: 1,
    stage: TournamentMatchStage.BRACKET,
    group: null,
    placeFrom: 1,
  }).map((match) => ({ ...match, placeFrom: null }))

  const rounds = Math.max(...winners.map((match) => match.round))
  const capacity = 2 ** rounds

  const grandFinal = createMatch({
    stage: TournamentMatchStage.GRAND_FINAL,
    group: null,
    round: 1,
    position: 0,
    placeFrom: 1,
  })

  // Where the loser of a winners match goes: the winners final's loser has only the grand final left to play for
  const dropOf = (match: EngineMatch) => {
    if (rounds === 1) {
      return { loserNextKey: grandFinal.key, loserNextSlot: 1 }
    }

    if (match.round === 1) {
      return {
        loserNextKey: losersKey(1, Math.floor(match.position / 2)),
        loserNextSlot: match.position % 2,
      }
    }

    // Winners round k + 1 meets the winners of losers round 2k - 1. Reversing the order every other time keeps two
    // teams that have met from meeting again right away
    const k = match.round - 1
    const count = capacity / 2 ** match.round
    const position = k % 2 === 1 ? count - 1 - match.position : match.position

    return { loserNextKey: losersKey(2 * k, position), loserNextSlot: 1 }
  }

  const winnersBracket = winners.map((match) => ({
    ...match,
    ...(match.round === rounds ? { nextKey: grandFinal.key, nextSlot: 0 } : {}),
    ...dropOf(match),
  }))

  // Losers rounds come in pairs: the first one is fed by the pair before it, the second adds the winners bracket's
  // losers of that level, so a pair's rounds hold C / 2^(level + 1) matches each
  const losersRounds = 2 * (rounds - 1)
  const losersMatchCount = (round: number) =>
    capacity / 2 ** (Math.ceil(round / 2) + 1)

  const losersBracket: EngineMatch[] = []
  let remaining = capacity

  for (let round = 1; round <= losersRounds; round += 1) {
    const count = losersMatchCount(round)
    const placeFrom = remaining - count + 1

    remaining -= count

    for (let position = 0; position < count; position += 1) {
      const isLast = round === losersRounds
      const isOdd = round % 2 === 1

      // An odd round's winner meets a dropped team at the same position, an even round's winners pair up
      let next: Pick<EngineMatch, 'nextKey' | 'nextSlot'>

      if (isLast) {
        next = { nextKey: grandFinal.key, nextSlot: 1 }
      } else if (isOdd) {
        next = { nextKey: losersKey(round + 1, position), nextSlot: 0 }
      } else {
        next = {
          nextKey: losersKey(round + 1, Math.floor(position / 2)),
          nextSlot: position % 2,
        }
      }

      losersBracket.push(
        createMatch({
          stage: TournamentMatchStage.LOSERS,
          group: null,
          round,
          position,
          placeFrom,
          ...next,
        }),
      )
    }
  }

  return [...winnersBracket, ...losersBracket, grandFinal]
}

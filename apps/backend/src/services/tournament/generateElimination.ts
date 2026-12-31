import { TournamentMatchStage } from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import { createMatch, newMatchKey } from './matchKey'
import { bracketOrder, snakeDeal } from './seeding'
import type { EngineMatch } from './types'

export interface EliminationOptions {
  teamIds: number[] // seed order, best first, at least 1
  matchSize: number
  advancePerMatch: number
  stage: TournamentMatchStage
  group: number | null
  placeFrom: number // the best place this bracket decides
}

// Builds every match of a bracket, all of them pending: the first round holds the teams, the later ones wait for the
// advancing teams. Byes and readiness are for the engine's settle step to decide.
export const generateElimination = (
  options: EliminationOptions,
): EngineMatch[] => {
  const { teamIds, matchSize, advancePerMatch, stage, group, placeFrom } =
    options
  const branching = matchSize / advancePerMatch

  let rounds = 1
  let capacity = matchSize
  while (capacity < teamIds.length) {
    capacity *= branching
    rounds += 1
  }

  const matchCountOf = (round: number) => branching ** (rounds - round)
  const matches: EngineMatch[] = []

  for (let round = 1; round <= rounds; round += 1) {
    const matchCount = matchCountOf(round)

    for (let position = 0; position < matchCount; position += 1) {
      const isFinal = round === rounds

      matches.push(
        createMatch({
          stage,
          group,
          round,
          position,
          nextKey: isFinal
            ? null
            : newMatchKey(
                stage,
                group,
                round + 1,
                Math.floor(position / branching),
              ),
          nextSlot: isFinal ? null : (position % branching) * advancePerMatch,
          placeFrom: isFinal
            ? placeFrom
            : placeFrom + matchCountOf(round + 1) * matchSize,
        }),
      )
    }
  }

  // An empty seat stays null, so the teams keep the slot of their row in the deal
  const seats: (number | null)[] = Array.from(
    { length: capacity },
    (_, index) => teamIds[index] ?? null,
  )
  const dealt = snakeDeal(seats, matchCountOf(1))
  const order = bracketOrder(matchCountOf(1), branching)

  matches
    .filter((match) => match.round === 1)
    .forEach((match) => {
      dealt[order[match.position]].forEach((teamId, slot) => {
        if (teamId !== null) {
          match.teams.push({ teamId, slot, score: null, rank: null })
        }
      })
    })

  return matches
}

// The two losers of the semi finals play for the place after the final's ones, which needs 1v1 matches
export const addThirdPlaceMatch = (
  matches: EngineMatch[],
  placeFrom: number,
): EngineMatch[] => {
  const rounds = Math.max(...matches.map((match) => match.round))

  // Without semi finals there are no losers to play for the third place
  if (rounds < 2) {
    return [...matches]
  }

  const semiFinals = matches.filter((match) => match.round === rounds - 1)
  const thirdPlace = createMatch({
    stage: TournamentMatchStage.THIRD_PLACE,
    group: semiFinals[0].group,
    round: 1,
    position: 0,
    placeFrom: placeFrom + 2,
  })

  return [
    ...matches.map((match) =>
      semiFinals.includes(match)
        ? {
            ...match,
            loserNextKey: thirdPlace.key,
            loserNextSlot: match.position,
          }
        : match,
    ),
    thirdPlace,
  ]
}

import type { TournamentMatchStage } from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import { createMatch } from './matchKey'
import type { EngineMatch } from './types'

// Every team plays every other one once (teams in seed order, best first). The circle method: one team stays in
// place while the others rotate, so every round pairs the teams across the list and no team plays twice in a round. An
// odd count gets an empty seat, whoever is paired with it sits out that round.
export const generateRoundRobin = (
  teamIds: number[],
  stage: TournamentMatchStage,
  group: number | null,
): EngineMatch[] => {
  let list: (number | null)[] =
    teamIds.length % 2 === 1 ? [...teamIds, null] : [...teamIds]
  const seatCount = list.length
  const matches: EngineMatch[] = []

  for (let round = 1; round < seatCount; round += 1) {
    let position = 0

    for (let index = 0; index < seatCount / 2; index += 1) {
      const first = list[index]
      const second = list[seatCount - 1 - index]

      if (first !== null && second !== null) {
        matches.push(
          createMatch({
            stage,
            group,
            round,
            position,
            teams: [
              { teamId: first, slot: 0, score: null, rank: null },
              { teamId: second, slot: 1, score: null, rank: null },
            ],
          }),
        )
        position += 1
      }
    }

    list = [list[0], list[seatCount - 1], ...list.slice(1, seatCount - 1)]
  }

  return matches
}

import { TournamentMatchStage } from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import { createMatch } from './matchKey'
import type { EngineMatch, EngineMatchTeam } from './types'

// Every round all teams (seed order, best first) play in matches of up to matchSize teams, null puts everyone into one
// match. The seeds are laid out in rows of one match each, and a team shifts by its row on every round, so it meets
// different opponents each time. A match always has at least 2 teams.
export const generateFfa = (
  teamIds: number[],
  rounds: number,
  matchSize: number | null,
): EngineMatch[] => {
  const teamCount = teamIds.length

  let heatCount = matchSize === null ? 1 : Math.ceil(teamCount / matchSize)

  if (teamCount < 2 * heatCount) {
    heatCount = Math.floor(teamCount / 2)
  }

  const matches: EngineMatch[] = []

  for (let round = 0; round < rounds; round += 1) {
    const heats: EngineMatchTeam[][] = Array.from(
      { length: heatCount },
      () => [],
    )

    teamIds.forEach((teamId, index) => {
      const row = Math.floor(index / heatCount)
      const column = index % heatCount
      const heat = heats[(column + round * row) % heatCount]

      heat.push({ teamId, slot: heat.length, score: null, rank: null })
    })

    heats.forEach((teams, position) => {
      matches.push(
        createMatch({
          stage: TournamentMatchStage.ROUND,
          group: null,
          round: round + 1,
          position,
          teams,
        }),
      )
    })
  }

  return matches
}

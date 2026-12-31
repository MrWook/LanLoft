import { TournamentMatchStage } from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import { createMatch } from './matchKey'
import type { EngineMatch } from './types'

// Splits the teams (by their index in seed order) into heats of the given capacities. The first round is the plain
// deal of the seeds, every later one avoids pairing teams again that have met: teams are placed in seed order, each
// into the heat whose teams it has met least (on a tie the heat with fewer teams, then the lower one), then teams of
// two heats swap places as long as that lowers the squared meetings inside the heats. met[a][b] counts the earlier
// rounds a and b shared a heat in.
const composeHeats = (capacities: number[], met: number[][]): number[][] => {
  const heats: number[][] = capacities.map(() => [])

  // The squared meetings of a team with the others of a heat, leaving out itself and one more team
  const costIn = (team: number, heat: number[], leftOut = -1) =>
    heat.reduce(
      (sum, other) =>
        other === team || other === leftOut ? sum : sum + met[team][other] ** 2,
      0,
    )

  for (let team = 0; team < met.length; team += 1) {
    let best = -1
    let bestMet = Infinity

    heats.forEach((heat, index) => {
      if (heat.length >= capacities[index]) {
        return
      }

      const metCount = heat.reduce((sum, other) => sum + met[team][other], 0)

      if (
        metCount < bestMet ||
        (metCount === bestMet && heat.length < heats[best].length)
      ) {
        best = index
        bestMet = metCount
      }
    })

    heats[best].push(team)
  }

  let changed = true

  while (changed) {
    changed = false

    for (let x = 0; x < heats.length; x += 1) {
      for (let y = x + 1; y < heats.length; y += 1) {
        for (let i = 0; i < heats[x].length; i += 1) {
          for (let j = 0; j < heats[y].length; j += 1) {
            const a = heats[x][i]
            const b = heats[y][j]
            const before = costIn(a, heats[x]) + costIn(b, heats[y])
            const after = costIn(a, heats[y], b) + costIn(b, heats[x], a)

            if (after < before) {
              heats[x][i] = b
              heats[y][j] = a
              changed = true
            }
          }
        }
      }
    }
  }

  // The seed order gives the slots, the best seed of a heat its position
  return heats
    .map((heat) => heat.sort((a, b) => a - b))
    .sort((a, b) => a[0] - b[0])
}

// Every round all teams (seed order, best first) play in matches of up to matchSize teams, null puts everyone into one
// match. Heat k holds floor(T / h) teams, plus one for the first T % h heats, and the heats are composed anew every
// round (see composeHeats). A match always has at least 2 teams.
export const generateFfa = (
  teamIds: number[],
  rounds: number,
  matchSize: number | null,
): EngineMatch[] => {
  const teamCount = teamIds.length

  if (teamCount < 2) {
    return []
  }

  let heatCount = matchSize === null ? 1 : Math.ceil(teamCount / matchSize)

  if (teamCount < 2 * heatCount) {
    heatCount = Math.floor(teamCount / 2)
  }

  const capacities = Array.from(
    { length: heatCount },
    (_, index) =>
      Math.floor(teamCount / heatCount) +
      (index < teamCount % heatCount ? 1 : 0),
  )
  const met = Array.from({ length: teamCount }, () =>
    new Array<number>(teamCount).fill(0),
  )
  const matches: EngineMatch[] = []

  for (let round = 1; round <= rounds; round += 1) {
    composeHeats(capacities, met).forEach((heat, position) => {
      matches.push(
        createMatch({
          stage: TournamentMatchStage.ROUND,
          group: null,
          round,
          position,
          teams: heat.map((team, slot) => ({
            teamId: teamIds[team],
            slot,
            score: null,
            rank: null,
          })),
        }),
      )

      for (const a of heat) {
        for (const b of heat) {
          if (a !== b) {
            met[a][b] += 1
          }
        }
      }
    })
  }

  return matches
}

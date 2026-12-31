import {
  TournamentMatchStage,
  TournamentMatchStatus,
} from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import { createMatch } from './matchKey'
import type { EngineMatch } from './types'

// The bye of a Swiss round: a done match of one team that won it, after the round's other matches
export const createSwissBye = (
  round: number,
  position: number,
  teamId: number,
): EngineMatch =>
  createMatch({
    stage: TournamentMatchStage.ROUND,
    group: null,
    round,
    position,
    status: TournamentMatchStatus.DONE,
    isBye: true,
    teams: [{ teamId, slot: 0, score: null, rank: 1 }],
  })

// The matches of a Swiss round, the pairs in the order of the draw (higher ranked team in slot 0) and the bye last
export const createSwissRound = (
  round: number,
  pairs: readonly (readonly [number, number])[],
  byeTeamId: number | null,
): EngineMatch[] => {
  const matches = pairs.map(([first, second], position) =>
    createMatch({
      stage: TournamentMatchStage.ROUND,
      group: null,
      round,
      position,
      teams: [
        { teamId: first, slot: 0, score: null, rank: null },
        { teamId: second, slot: 1, score: null, rank: null },
      ],
    }),
  )

  return byeTeamId === null
    ? matches
    : [...matches, createSwissBye(round, pairs.length, byeTeamId)]
}

// Round 1 of a Swiss tournament (teams in seed order, best first): nobody has points yet, so the top half meets the
// bottom half, seed 1 against the first seed below the middle. An odd count gives the lowest seed the bye. The later
// rounds are drawn from the results, one after another.
export const generateSwiss = (teamIds: readonly number[]): EngineMatch[] => {
  const hasBye = teamIds.length % 2 === 1
  const playing = hasBye ? teamIds.slice(0, -1) : [...teamIds]
  const half = playing.length / 2
  const pairs = playing
    .slice(0, half)
    .map((teamId, index): [number, number] => [teamId, playing[half + index]])

  return createSwissRound(1, pairs, hasBye ? (teamIds.at(-1) ?? null) : null)
}

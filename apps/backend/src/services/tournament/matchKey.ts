import {
  TournamentMatchStage,
  TournamentMatchStatus,
} from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import type { ResolvedTournamentSettings } from '@repo/shared/src/api/gaming/tournaments/tournamentSettings'
import type { EngineMatch } from './types'

export const newMatchKey = (
  stage: TournamentMatchStage,
  group: number | null,
  round: number,
  position: number,
): string => `new:${stage}:${group ?? 0}:${round}:${position}`

const ELIMINATION_STAGES = [
  TournamentMatchStage.BRACKET,
  TournamentMatchStage.LOSERS,
  TournamentMatchStage.GRAND_FINAL,
  TournamentMatchStage.THIRD_PLACE,
  TournamentMatchStage.PLACEMENT,
  TournamentMatchStage.PLAYOFFS,
]

export const isEliminationStage = (stage: TournamentMatchStage): boolean =>
  ELIMINATION_STAGES.includes(stage)

// How many teams of a match move on to the next one
export const advanceCount = (
  stage: TournamentMatchStage,
  settings: ResolvedTournamentSettings,
): number =>
  stage === TournamentMatchStage.BRACKET ||
  stage === TournamentMatchStage.PLACEMENT
    ? settings.advancePerMatch
    : 1

export const createMatch = (
  fields: Pick<EngineMatch, 'stage' | 'group' | 'round' | 'position'> &
    Partial<EngineMatch>,
): EngineMatch => ({
  key: newMatchKey(fields.stage, fields.group, fields.round, fields.position),
  status: TournamentMatchStatus.PENDING,
  isBye: false,
  nextKey: null,
  nextSlot: null,
  loserNextKey: null,
  loserNextSlot: null,
  placeFrom: null,
  reportedByTeamId: null,
  teams: [],
  ...fields,
})

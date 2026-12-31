import type {
  TournamentMatchStage,
  TournamentMatchStatus,
  TournamentMode,
} from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import type { ResolvedTournamentSettings } from '@repo/shared/src/api/gaming/tournaments/tournamentSettings'

export interface EngineMatchTeam {
  teamId: number
  slot: number
  score: number | null
  rank: number | null
}

export interface EngineMatch {
  // String(id) for a stored match, newMatchKey(…) for one the engine just created
  key: string
  stage: TournamentMatchStage
  group: number | null
  round: number // 1-based
  position: number // 0-based within stage, group and round
  status: TournamentMatchStatus
  isBye: boolean
  nextKey: string | null
  nextSlot: number | null
  loserNextKey: string | null
  loserNextSlot: number | null
  placeFrom: number | null
  reportedByTeamId: number | null
  teams: EngineMatchTeam[]
}

// A team that plays, seed 1 is the best
export interface EngineTeam {
  id: number
  seed: number
}

export interface EngineTournament {
  mode: TournamentMode
  settings: ResolvedTournamentSettings
  teams: EngineTeam[]
  matches: EngineMatch[]
}

export interface ResultInput {
  teamId: number
  score: number | null
  rank: number | null
}

export interface MatchResultEntry {
  teamId: number
  score: number | null
  rank: number
}

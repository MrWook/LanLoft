import type {
  TournamentMatchStage,
  TournamentMatchStatus,
  TournamentMode,
  TournamentStatus,
  TournamentTeamStatus,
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
  // Only a Swiss team drops out: it stays in the standings, but is drawn no more
  isWithdrawn?: boolean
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

// A team of the tournament as the state changes see it
export interface StateTeam {
  id: number
  status: TournamentTeamStatus
  seed: number | null
  // null for a guest
  memberUserIds: (number | null)[]
}

// Everything a state change reads, as it is stored
export interface TournamentState {
  mode: TournamentMode
  status: TournamentStatus
  settings: ResolvedTournamentSettings
  minTeamSize: number
  teams: StateTeam[]
  matches: EngineMatch[]
}

// What a state change writes, left out what stays as it is
export interface StateChange {
  status?: TournamentStatus
  teams?: { id: number; status: TournamentTeamStatus; seed: number | null }[]
  // the complete new list of matches; the repository stores the difference
  matches?: EngineMatch[]
  // the teams to delete, with their members
  removedTeamIds?: number[]
}

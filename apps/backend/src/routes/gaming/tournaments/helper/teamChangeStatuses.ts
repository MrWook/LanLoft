import { TournamentStatus } from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'

// The statuses of a tournament in which the repository lets a route change its teams: attendees while the sign-ups
// are open, admins from the draft on, and an admin renames a team in any status
export const OPEN_STATUSES = [
  TournamentStatus.REGISTRATION,
  TournamentStatus.CHECK_IN,
]
export const ADMIN_OPEN_STATUSES = [TournamentStatus.DRAFT, ...OPEN_STATUSES]
export const ANY_STATUS = Object.values(TournamentStatus)

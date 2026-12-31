import { type TournamentStandingRow } from '@repo/shared/src/api/gaming/tournaments/tournamentStanding.schema'
import { type TournamentLabel } from '~/components/pages/gaming/tournaments/tournamentLabels'

// A column of a TournamentTable after the place and the team
export interface TournamentTableColumn {
  key: string
  label: TournamentLabel
  // the full word of an abbreviated label, which a screen reader and a hover get
  title?: TournamentLabel
  // the column the ranking is decided by, in bold
  isTotal?: boolean
  // what the column shows for a team, null for nothing to show yet
  value: (row: TournamentStandingRow) => string | number | null
}

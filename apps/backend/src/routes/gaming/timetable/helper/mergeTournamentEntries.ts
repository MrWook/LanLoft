import type {
  ListTimetablePayloadSchema,
  TimetableActivity,
  TimetableTournament,
  TimetableTournamentProgress,
} from '@repo/shared/src/api/gaming/timetable/listTimetable.schema'
import { TournamentStatus } from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import type { TimetableTable } from '../../../../db/schema/independent/timetable'
import type { TimetableTournamentRow } from '../../../../db/repository/Tournament'

type TimetableRow = Pick<
  TimetableTable,
  'id' | 'title' | 'details' | 'start' | 'end'
>
type TournamentRow = Pick<
  TimetableTournamentRow,
  'id' | 'name' | 'startsAt' | 'status' | 'gameName'
>

// The response is built from strings, since the serializer of a union picks its branch by checking the value and a
// Date is no date-time string
const toActivity = (row: TimetableRow): TimetableActivity => ({
  kind: 'entry',
  id: row.id,
  title: row.title,
  details: row.details,
  start: row.start.toISOString(),
  end: row.end.toISOString(),
})

// The timetable lists no draft, which counts as not started like the sign-up and the check-in
const toProgress = (status: TournamentStatus): TimetableTournamentProgress => {
  switch (status) {
    case TournamentStatus.DRAFT:
    case TournamentStatus.REGISTRATION:
    case TournamentStatus.CHECK_IN:
      return 'notStarted'
    case TournamentStatus.RUNNING:
      return 'running'
    case TournamentStatus.DONE:
      return 'done'
    default: {
      const exhaustive: never = status
      throw new Error(`Unhandled status ${JSON.stringify(exhaustive)}`)
    }
  }
}

const toTournament = (row: TournamentRow): TimetableTournament => ({
  kind: 'tournament',
  tournamentId: row.id,
  title: row.name,
  start: row.startsAt.toISOString(),
  checkInOpen: row.status === TournamentStatus.CHECK_IN,
  progress: toProgress(row.status),
  gameName: row.gameName,
})

// The entries and the tournaments by their start. The sort is stable and the entries come first, so at the same start
// an entry stays in front of a tournament and each list keeps its own order.
const mergeTournamentEntries = (
  entries: readonly TimetableRow[],
  tournaments: readonly TournamentRow[],
): ListTimetablePayloadSchema =>
  [...entries.map(toActivity), ...tournaments.map(toTournament)].sort(
    (first, second) =>
      new Date(first.start).getTime() - new Date(second.start).getTime(),
  )

export default mergeTournamentEntries

import { and, asc, inArray, like, or } from 'drizzle-orm'
import { LISTED_TOURNAMENT_STATUSES } from '../../../db/repository/Attendees'
import tournamentsTable from '../../../db/schema/tournament/tournaments'
import type { SearchSource } from '../types'
import titleMatchFirst from './titleMatchFirst'

// The tournaments the attendee list links to, found by their name or their game.
const tournamentSource: SearchSource = {
  kind: 'tournament',
  permission: 'tournamentList',
  menuKey: 'tournaments',
  find: async (db, query) => {
    const rows = await db
      .select({
        id: tournamentsTable.id,
        name: tournamentsTable.name,
        gameName: tournamentsTable.gameName,
      })
      .from(tournamentsTable)
      .where(
        and(
          inArray(tournamentsTable.status, LISTED_TOURNAMENT_STATUSES),
          or(
            like(tournamentsTable.name, query.pattern),
            like(tournamentsTable.gameName, query.pattern),
          ),
        ),
      )
      .orderBy(
        titleMatchFirst(
          query.pattern,
          tournamentsTable.name,
          tournamentsTable.gameName,
        ),
        asc(tournamentsTable.name),
      )
      .limit(query.limit)
      .execute()

    return rows.map((row) => ({
      kind: 'tournament',
      id: String(row.id),
      title: row.name,
      excerpt: row.gameName,
      path: `/gaming/tournaments/${row.id}`,
    }))
  },
}

export default tournamentSource

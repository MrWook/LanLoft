import { and, asc, like, or } from 'drizzle-orm'
import { isNotDraft } from '../../../db/repository/Tournament'
import tournamentsTable from '../../../db/schema/tournament/tournaments'
import type { SearchSource } from '../types'
import titleMatchFirst from './titleMatchFirst'

// The tournaments the tournaments page lists (every one but a draft), found by their name or their game.
const tournamentSource: SearchSource = {
  kind: 'tournament',
  permission: null,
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
          isNotDraft(),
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

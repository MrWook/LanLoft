import { and, asc, eq, like } from 'drizzle-orm'
import gameInformationTable from '../../../db/schema/independent/gameInformation'
import type { SearchSource } from '../types'

// The games with an information page in the language, found by their name.
const gameSource: SearchSource = {
  kind: 'game',
  permission: 'gameInformationList',
  menuKey: 'gameInformation',
  find: async (db, query) => {
    const rows = await db
      .select({
        id: gameInformationTable.id,
        name: gameInformationTable.name,
        slug: gameInformationTable.slug,
      })
      .from(gameInformationTable)
      .where(
        and(
          eq(gameInformationTable.language, query.language),
          like(gameInformationTable.name, query.pattern),
        ),
      )
      .orderBy(asc(gameInformationTable.name))
      .limit(query.limit)
      .execute()

    return rows.map((row) => ({
      kind: 'game',
      id: String(row.id),
      title: row.name,
      excerpt: null,
      path: `/gaming/gameInformation/${row.slug}`,
    }))
  },
}

export default gameSource

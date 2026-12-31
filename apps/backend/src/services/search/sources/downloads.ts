import { asc, like, or } from 'drizzle-orm'
import downloadsTable from '../../../db/schema/independent/downloads'
import toExcerpt from '../excerpt'
import { SEARCH_EXCERPT_LENGTH, type SearchSource } from '../types'
import titleMatchFirst from './titleMatchFirst'

const downloadSource: SearchSource = {
  kind: 'download',
  permission: 'downloadsList',
  menuKey: 'downloads',
  find: async (db, query) => {
    const rows = await db
      .select({
        id: downloadsTable.id,
        name: downloadsTable.name,
        description: downloadsTable.description,
      })
      .from(downloadsTable)
      .where(
        or(
          like(downloadsTable.name, query.pattern),
          like(downloadsTable.description, query.pattern),
        ),
      )
      .orderBy(
        titleMatchFirst(query.pattern, downloadsTable.name),
        asc(downloadsTable.name),
      )
      .limit(query.limit)
      .execute()

    return rows.map((row) => ({
      kind: 'download',
      id: String(row.id),
      title: row.name,
      excerpt: row.description
        ? toExcerpt(row.description, query.text, SEARCH_EXCERPT_LENGTH)
        : null,
      path: `/general/downloads?highlight=${row.id}`,
    }))
  },
}

export default downloadSource

import { asc, like, or } from 'drizzle-orm'
import timetableTable from '../../../db/schema/independent/timetable'
import toExcerpt from '../excerpt'
import { SEARCH_EXCERPT_LENGTH, type SearchSource } from '../types'
import titleMatchFirst from './titleMatchFirst'

const timetableSource: SearchSource = {
  kind: 'timetable',
  permission: 'timetableList',
  menuKey: 'timetable',
  find: async (db, query) => {
    const rows = await db
      .select({
        id: timetableTable.id,
        title: timetableTable.title,
        details: timetableTable.details,
      })
      .from(timetableTable)
      .where(
        or(
          like(timetableTable.title, query.pattern),
          like(timetableTable.details, query.pattern),
        ),
      )
      .orderBy(
        titleMatchFirst(query.pattern, timetableTable.title),
        asc(timetableTable.title),
      )
      .limit(query.limit)
      .execute()

    return rows.map((row) => ({
      kind: 'timetable',
      id: String(row.id),
      title: row.title,
      excerpt: toExcerpt(row.details, query.text, SEARCH_EXCERPT_LENGTH),
      path: `/gaming/timetable?highlight=${row.id}`,
    }))
  },
}

export default timetableSource

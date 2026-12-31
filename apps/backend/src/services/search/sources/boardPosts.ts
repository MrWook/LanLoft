import { and, asc, gt, isNotNull, isNull, like, or } from 'drizzle-orm'
import { BOARD_RESOLVED_VISIBLE_MS } from '../../../db/repository/BoardPosts'
import boardPostsTable from '../../../db/schema/boardPosts'
import toExcerpt from '../excerpt'
import { SEARCH_EXCERPT_LENGTH, type SearchSource } from '../types'
import titleMatchFirst from './titleMatchFirst'

// The posts the board lists: open ones, those resolved within the last day and every lent one.
const boardPostSource: SearchSource = {
  kind: 'boardPost',
  permission: 'boardList',
  menuKey: 'board',
  find: async (db, query) => {
    const cutoff = new Date(Date.now() - BOARD_RESOLVED_VISIBLE_MS)
    const rows = await db
      .select({
        id: boardPostsTable.id,
        title: boardPostsTable.title,
        body: boardPostsTable.body,
      })
      .from(boardPostsTable)
      .where(
        and(
          or(
            isNotNull(boardPostsTable.borrowerUserId),
            gt(boardPostsTable.resolvedAt, cutoff),
            isNull(boardPostsTable.resolvedAt),
          ),
          or(
            like(boardPostsTable.title, query.pattern),
            like(boardPostsTable.body, query.pattern),
          ),
        ),
      )
      .orderBy(
        titleMatchFirst(query.pattern, boardPostsTable.title),
        asc(boardPostsTable.title),
      )
      .limit(query.limit)
      .execute()

    return rows.map((row) => ({
      kind: 'boardPost',
      id: String(row.id),
      title: row.title,
      excerpt: row.body
        ? toExcerpt(row.body, query.text, SEARCH_EXCERPT_LENGTH)
        : null,
      path: `/general/board?highlight=${row.id}`,
    }))
  },
}

export default boardPostSource

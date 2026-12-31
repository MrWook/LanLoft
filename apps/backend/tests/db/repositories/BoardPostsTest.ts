import { inArray } from 'drizzle-orm'
import { BoardPostKind } from '@repo/shared/src/api/general/board/boardFields.schema'
import BoardPostsRepository from '../../../src/db/repository/BoardPosts'
import boardPostsTable, {
  type BoardPostsTable,
} from '../../../src/db/schema/boardPosts'

class BoardPostsTestRepository extends BoardPostsRepository {
  async seedEntry(userId: number, overwriteEntry?: Partial<BoardPostsTable>) {
    const values = {
      kind: BoardPostKind.LOST,
      title: 'someTitle',
      body: null,
      createdAt: new Date('2026-11-20T10:00:00.000Z'),
      ...overwriteEntry,
      userId,
    }
    const result = await this.db
      .insert(boardPostsTable)
      .values(values)
      .execute()
    return { ...values, id: result[0].insertId }
  }

  // The specs share one table, so each removes only the posts it made
  async deleteEntries(ids: number[]) {
    if (ids.length === 0) return
    await this.db
      .delete(boardPostsTable)
      .where(inArray(boardPostsTable.id, ids))
      .execute()
  }
}

export default BoardPostsTestRepository

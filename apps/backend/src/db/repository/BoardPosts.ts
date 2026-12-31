import type { MySql2Database } from 'drizzle-orm/mysql2'
import {
  aliasedTable,
  asc,
  desc,
  eq,
  gt,
  isNotNull,
  isNull,
  or,
} from 'drizzle-orm'
import type { BoardPostKind } from '@repo/shared/src/api/general/board/boardFields.schema'
import boardPostsTable, { type BoardPostsTable } from '../schema/boardPosts'
import usersTable from '../schema/users'

// A resolved post stays on the board for this long
export const BOARD_RESOLVED_VISIBLE_MS = 24 * 60 * 60 * 1000

export interface BoardPostFields {
  kind: BoardPostKind
  title: string
  body: string | null
}

export interface BoardPostCreateFields extends BoardPostFields {
  createdAt: Date
}

export interface BoardPostUpdateFields extends BoardPostFields {
  resolvedAt: Date | null
  borrowerUserId: number | null
  lentAt: Date | null
}

export interface BoardPostListRow {
  id: number
  kind: BoardPostKind
  title: string
  body: string | null
  resolvedAt: Date | null
  createdAt: Date
  lentAt: Date | null
  authorId: number
  authorUsername: string
  authorNickname: string | null
  borrowerId: number | null
  borrowerUsername: string | null
  borrowerNickname: string | null
}

export interface BoardLoanRow {
  id: number
  title: string
  lentAt: Date | null
  ownerUsername: string
  ownerNickname: string | null
  borrowerUsername: string
  borrowerNickname: string | null
}

const borrowerAlias = aliasedTable(usersTable, 'borrower')

class BoardPostsRepository {
  constructor(protected db: MySql2Database) {
    this.db = db
  }

  // The open posts, those resolved within the last day and every lent post, so a loan never drops out of sight
  async findVisible(now: Date): Promise<BoardPostListRow[]> {
    const cutoff = new Date(now.getTime() - BOARD_RESOLVED_VISIBLE_MS)
    return await this.db
      .select({
        id: boardPostsTable.id,
        kind: boardPostsTable.kind,
        title: boardPostsTable.title,
        body: boardPostsTable.body,
        resolvedAt: boardPostsTable.resolvedAt,
        createdAt: boardPostsTable.createdAt,
        lentAt: boardPostsTable.lentAt,
        authorId: usersTable.id,
        authorUsername: usersTable.username,
        authorNickname: usersTable.nickname,
        borrowerId: borrowerAlias.id,
        borrowerUsername: borrowerAlias.username,
        borrowerNickname: borrowerAlias.nickname,
      })
      .from(boardPostsTable)
      .innerJoin(usersTable, eq(boardPostsTable.userId, usersTable.id))
      .leftJoin(
        borrowerAlias,
        eq(boardPostsTable.borrowerUserId, borrowerAlias.id),
      )
      .where(
        or(
          isNotNull(boardPostsTable.borrowerUserId),
          gt(boardPostsTable.resolvedAt, cutoff),
          isNull(boardPostsTable.resolvedAt),
        ),
      )
      .orderBy(desc(boardPostsTable.createdAt), desc(boardPostsTable.id))
      .execute()
  }

  // The things that are lent out right now, the oldest loan first; the archive deletes them with the board
  async findLent(): Promise<BoardLoanRow[]> {
    return await this.db
      .select({
        id: boardPostsTable.id,
        title: boardPostsTable.title,
        lentAt: boardPostsTable.lentAt,
        ownerUsername: usersTable.username,
        ownerNickname: usersTable.nickname,
        borrowerUsername: borrowerAlias.username,
        borrowerNickname: borrowerAlias.nickname,
      })
      .from(boardPostsTable)
      .innerJoin(usersTable, eq(boardPostsTable.userId, usersTable.id))
      .innerJoin(
        borrowerAlias,
        eq(boardPostsTable.borrowerUserId, borrowerAlias.id),
      )
      .orderBy(asc(boardPostsTable.lentAt), asc(boardPostsTable.id))
      .execute()
  }

  async findById(id: number): Promise<BoardPostsTable | null> {
    const result = await this.db
      .select()
      .from(boardPostsTable)
      .where(eq(boardPostsTable.id, id))
      .limit(1)
      .execute()
    return result[0] ?? null
  }

  async create(userId: number, fields: BoardPostCreateFields): Promise<number> {
    const result = await this.db
      .insert(boardPostsTable)
      .values({ ...fields, userId })
      .execute()
    return result[0].insertId
  }

  async update(id: number, fields: BoardPostUpdateFields): Promise<void> {
    await this.db
      .update(boardPostsTable)
      .set(fields)
      .where(eq(boardPostsTable.id, id))
      .execute()
  }

  async remove(id: number): Promise<boolean> {
    const result = await this.db
      .delete(boardPostsTable)
      .where(eq(boardPostsTable.id, id))
      .execute()
    return result[0].affectedRows > 0
  }

  // null means the thing is back, which clears the date of the loan as well
  async setBorrower(
    id: number,
    borrowerUserId: number | null,
    now: Date,
  ): Promise<void> {
    await this.db
      .update(boardPostsTable)
      .set({
        borrowerUserId,
        lentAt: borrowerUserId === null ? null : now,
      })
      .where(eq(boardPostsTable.id, id))
      .execute()
  }
}

export default BoardPostsRepository

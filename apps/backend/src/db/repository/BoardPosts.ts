import type { MySql2Database } from 'drizzle-orm/mysql2'
import {
  aliasedTable,
  and,
  asc,
  desc,
  eq,
  gt,
  isNotNull,
  isNull,
  or,
} from 'drizzle-orm'
import { BoardPostKind } from '@repo/shared/src/api/general/board/boardFields.schema'
import boardPostsTable, { type BoardPostsTable } from '../schema/boardPosts'
import usersTable from '../schema/users'
import isMissingReference from '../isMissingReference'

// Whether a write failed because its author was deleted after the request was authenticated
export const isMissingBoardAuthor = (error: unknown): boolean =>
  isMissingReference(error, 'boardPosts_userId_users_id_fkey')

// Whether a lend failed because the borrower was deleted after the route checked it
export const isMissingBoardBorrower = (error: unknown): boolean =>
  isMissingReference(error, 'boardPosts_borrowerUserId_users_id_fkey')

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

// The loan is left out on purpose: only the lend route writes it, so an edit cannot undo a lend that raced it
export interface BoardPostUpdateFields extends BoardPostFields {
  resolvedAt: Date | null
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

// The open posts, those resolved within the last day and every lent post, so a loan never drops out of sight
export const isBoardPostVisible = (cutoff: Date) =>
  or(
    isNotNull(boardPostsTable.borrowerUserId),
    gt(boardPostsTable.resolvedAt, cutoff),
    isNull(boardPostsTable.resolvedAt),
  )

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
      .where(isBoardPostVisible(cutoff))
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

  // With requireNoLoan the update only applies while nothing is lent out, which is checked in the same statement, so a
  // lend that lands between the read of the route and this write makes it fail instead of being resolved or re-kinded
  // away. false means no row matched: the post is gone or it is lent out now.
  async update(
    id: number,
    fields: BoardPostUpdateFields,
    requireNoLoan: boolean,
  ): Promise<boolean> {
    const result = await this.db
      .update(boardPostsTable)
      .set(fields)
      .where(
        and(
          eq(boardPostsTable.id, id),
          requireNoLoan ? isNull(boardPostsTable.borrowerUserId) : undefined,
        ),
      )
      .execute()
    // mysql2 sets FOUND_ROWS, so affectedRows counts a matched row even when nothing changed
    return result[0].affectedRows > 0
  }

  // Removes only a post that isn't lent out, checked in the same statement like the edit, so a loan never drops out
  // of sight. false means no row matched.
  async remove(id: number): Promise<boolean> {
    const result = await this.db
      .delete(boardPostsTable)
      .where(
        and(eq(boardPostsTable.id, id), isNull(boardPostsTable.borrowerUserId)),
      )
      .execute()
    return result[0].affectedRows > 0
  }

  // Lends only a free, open lend post, checked in the same statement, so two lends at once cannot replace each other
  // and an edit that resolved or re-kinded the post in between wins. false means no row matched.
  async lend(id: number, borrowerUserId: number, now: Date): Promise<boolean> {
    const result = await this.db
      .update(boardPostsTable)
      .set({ borrowerUserId, lentAt: now })
      .where(
        and(
          eq(boardPostsTable.id, id),
          eq(boardPostsTable.kind, BoardPostKind.LEND),
          isNull(boardPostsTable.borrowerUserId),
          isNull(boardPostsTable.resolvedAt),
        ),
      )
      .execute()
    return result[0].affectedRows > 0
  }

  // The thing is back, which clears the date of the loan as well. false means the post is gone or wasn't lent out.
  async markReturned(id: number): Promise<boolean> {
    const result = await this.db
      .update(boardPostsTable)
      .set({ borrowerUserId: null, lentAt: null })
      .where(
        and(
          eq(boardPostsTable.id, id),
          isNotNull(boardPostsTable.borrowerUserId),
        ),
      )
      .execute()
    return result[0].affectedRows > 0
  }
}

export default BoardPostsRepository

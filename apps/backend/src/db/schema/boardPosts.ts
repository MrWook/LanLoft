import {
  mysqlTable,
  int,
  varchar,
  datetime,
  mysqlEnum,
  index,
} from 'drizzle-orm/mysql-core'
import { BoardPostKind } from '@repo/shared/src/api/general/board/boardFields.schema'
import usersTable from './users'

// The posts of the lost and found and lending board. A resolved post stays for a day and is then left out of the list.
const boardPostsTable = mysqlTable(
  'boardPosts',
  {
    id: int('id').autoincrement().primaryKey(),
    userId: int('userId')
      .notNull()
      .references(() => usersTable.id, {
        onDelete: 'cascade',
        onUpdate: 'restrict',
      }),
    kind: mysqlEnum('kind', BoardPostKind).notNull(),
    title: varchar('title', { length: 80 }).notNull(),
    body: varchar('body', { length: 1000 }),
    resolvedAt: datetime('resolvedAt', { mode: 'date' }),
    // only a lend post has a borrower; a deleted borrower makes the thing available again
    borrowerUserId: int('borrowerUserId').references(() => usersTable.id, {
      onDelete: 'set null',
      onUpdate: 'restrict',
    }),
    lentAt: datetime('lentAt', { mode: 'date' }),
    createdAt: datetime('createdAt', { mode: 'date' }).notNull(),
  },
  (table) => [
    index('boardPosts_userId_idx').on(table.userId),
    index('boardPosts_borrowerUserId_idx').on(table.borrowerUserId),
  ],
)

export default boardPostsTable

export type BoardPostsTable = typeof boardPostsTable.$inferSelect // return type when queried
export type BoardPostsTableNew = typeof boardPostsTable.$inferInsert // insert type

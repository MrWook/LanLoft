import { mysqlTable, int, datetime, primaryKey } from 'drizzle-orm/mysql-core'
import { createInsertSchema, createSelectSchema } from 'drizzle-orm/typebox'
import { relations } from 'drizzle-orm/_relations'
import usersTable from './users'
import gameSearchTable from './gameSearch'

// The players of a search, its creator among them. The key holds a user to one place in a search.
const gameSearchUsersTable = mysqlTable(
  'gameSearchUsers',
  {
    gameSearchId: int('gameSearchId')
      .notNull()
      .references(() => gameSearchTable.id, {
        onDelete: 'cascade',
        onUpdate: 'restrict',
      }),
    userId: int('userId')
      .notNull()
      .references(() => usersTable.id, {
        onDelete: 'cascade',
        onUpdate: 'restrict',
      }),
    // the order of the players, the creator joins first
    joinedAt: datetime('joinedAt', { mode: 'date' }).notNull(),
  },
  (table) => [primaryKey({ columns: [table.gameSearchId, table.userId] })],
)

export const gameSearchUsersRelations = relations(
  gameSearchUsersTable,
  ({ one }) => ({
    gameSearch: one(gameSearchTable, {
      fields: [gameSearchUsersTable.gameSearchId],
      references: [gameSearchTable.id],
    }),
    user: one(usersTable, {
      fields: [gameSearchUsersTable.userId],
      references: [usersTable.id],
    }),
  }),
)

export default gameSearchUsersTable

export type GameSearchUsersTable = typeof gameSearchUsersTable.$inferSelect // return type when queried
export type GameSearchUsersTableNew = typeof gameSearchUsersTable.$inferInsert // insert type

// Schema for inserting a user - can be used to validate API requests
export const insertGameSearchUsersSchema =
  createInsertSchema(gameSearchUsersTable)
// Schema for selecting a user - can be used to validate API responses
export const selectGameSearchUsersSchemaEntry =
  createSelectSchema(gameSearchUsersTable)

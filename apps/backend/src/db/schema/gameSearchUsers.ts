import { mysqlTable, int, boolean } from 'drizzle-orm/mysql-core'
import { createInsertSchema, createSelectSchema } from 'drizzle-typebox'
import { Type } from '@fastify/type-provider-typebox'
import { relations } from 'drizzle-orm'
import usersTable from './users'
import gameSearchTable from './gameSearch'

const gameSearchUsersTable = mysqlTable('gameSearchUsers', {
  userId: int('userId')
    .notNull()
    .references(() => usersTable.id, {
      onDelete: 'restrict',
      onUpdate: 'restrict',
    }),
  gameSearchId: int('gameSearchId')
    .notNull()
    .references(() => gameSearchTable.id, {
      onDelete: 'restrict',
      onUpdate: 'restrict',
    }),
  creator: boolean('creator').notNull(),
})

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
export const selectGameSearchUsersSchema = Type.Array(
  createSelectSchema(gameSearchUsersTable),
)

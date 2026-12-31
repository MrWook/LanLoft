import { mysqlTable, varchar, int, mysqlEnum } from 'drizzle-orm/mysql-core'
import { createInsertSchema, createSelectSchema } from 'drizzle-typebox'
import { Type } from '@fastify/type-provider-typebox'
import { relations } from 'drizzle-orm/relations'
import gameSearchUsersTable from './gameSearchUsers'

export enum GameSearchStatus {
  OPEN = 'open',
  RUNNING = 'running',
  DONE = 'done',
}
// this is needed so it has the correct type
const statusArray = Object.values(GameSearchStatus) as [string, ...string[]]
const gameSearchTable = mysqlTable('gameSearch', {
  id: int('id').autoincrement().primaryKey(),
  game: varchar('name', { length: 191 }).notNull(),
  map: varchar('map', { length: 191 }).notNull(),
  maxPlayers: int('maxPlayers').notNull(),
  status: mysqlEnum('status', statusArray),
})

export const gameSearchRelations = relations(gameSearchTable, ({ many }) => ({
  gameSearchUsers: many(gameSearchUsersTable),
}))

export default gameSearchTable

export type GameSearchTable = typeof gameSearchTable.$inferSelect // return type when queried
export type GameSearchTableNew = typeof gameSearchTable.$inferInsert // insert type

// Schema for inserting a user - can be used to validate API requests
export const insertGameSearchSchema = createInsertSchema(gameSearchTable)
// Schema for selecting a user - can be used to validate API responses
export const selectGameSearchSchema = Type.Array(
  // @ts-expect-error don't know what this means but its annoying
  createSelectSchema(gameSearchTable),
)

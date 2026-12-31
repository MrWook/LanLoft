import { mysqlTable, varchar, boolean, int } from 'drizzle-orm/mysql-core'
import { createInsertSchema, createSelectSchema } from 'drizzle-typebox'
import { Type } from '@fastify/type-provider-typebox'

const gameServersTable = mysqlTable('gameServers', {
  id: int('id').autoincrement().primaryKey(),
  gamedigId: varchar('gamedigId', { length: 191 }).notNull(),
  ip: varchar('ip', { length: 191 }).notNull(),
  port: varchar('port', { length: 5 }).notNull(),
  customServer: boolean('customServer').default(false).notNull(),
})

export default gameServersTable

export type GameServersTable = typeof gameServersTable.$inferSelect // return type when queried
export type GameServersTableNew = typeof gameServersTable.$inferInsert // insert type

// Schema for inserting a user - can be used to validate API requests
export const insertGameServersSchema = createInsertSchema(gameServersTable)
// Schema for selecting a user - can be used to validate API responses
export const selectGameServersSchema = Type.Array(
  createSelectSchema(gameServersTable),
)

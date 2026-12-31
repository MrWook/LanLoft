import {
  mysqlTable,
  varchar,
  boolean,
  int,
  longtext,
} from 'drizzle-orm/mysql-core'
import { createInsertSchema, createSelectSchema } from 'drizzle-typebox'
import { Type } from '@fastify/type-provider-typebox'

const gameServersTable = mysqlTable('gameServers', {
  id: int('id').autoincrement().primaryKey(),
  gameName: varchar('gameName', { length: 191 }).notNull(),
  ip: varchar('ip', { length: 191 }).notNull(),
  port: varchar('port', { length: 5 }).notNull(),
  customServer: boolean('customServer').default(false).notNull(),
  serverName: varchar('serverName', { length: 191 }),
  map: varchar('map', { length: 191 }),
  maxPlayers: int('maxPlayers'),
  players: longtext('players'),
  bots: longtext('bots'),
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

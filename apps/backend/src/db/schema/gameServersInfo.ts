import {
  mysqlTable,
  varchar,
  int,
  longtext,
  boolean,
} from 'drizzle-orm/mysql-core'
import { relations } from 'drizzle-orm/_relations'
import { createInsertSchema, createSelectSchema } from 'drizzle-orm/typebox'
import gameServersTable from './gameServers'

const gameServersInfoTable = mysqlTable('gameServerInfo', {
  serverId: int('serverId')
    .notNull()
    .primaryKey()
    .references(() => gameServersTable.id, {
      onDelete: 'cascade',
      onUpdate: 'restrict',
    }),
  // a server can answer without a name, so whether it answered is kept on its own
  online: boolean('online').notNull().default(false),
  name: varchar('name', { length: 191 }).notNull(),
  map: varchar('map', { length: 191 }).notNull(),
  maxPlayers: int('maxPlayers').notNull(),
  players: longtext('players'),
  bots: longtext('bots'),
})

export const gameServersInfoRelations = relations(
  gameServersInfoTable,
  ({ one }) => ({
    gameServers: one(gameServersTable, {
      fields: [gameServersInfoTable.serverId],
      references: [gameServersTable.id],
    }),
  }),
)

export default gameServersInfoTable

export type GameServersInfoTable = typeof gameServersInfoTable.$inferSelect // return type when queried
export type GameServersInfoTableNew = typeof gameServersInfoTable.$inferInsert // insert type

// Schema for inserting a user - can be used to validate API requests
export const insertGameServersInfoSchema =
  createInsertSchema(gameServersInfoTable)
// Schema for selecting a user - can be used to validate API responses
export const selectGameServersInfoSchemaEntry =
  createSelectSchema(gameServersInfoTable)

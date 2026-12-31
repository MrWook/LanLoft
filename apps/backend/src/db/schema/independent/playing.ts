import { mysqlTable, varchar, datetime } from 'drizzle-orm/mysql-core'
import { createInsertSchema, createSelectSchema } from 'drizzle-orm/typebox'

export const playingTable = mysqlTable('playing', {
  hash: varchar('hash', { length: 191 }).notNull().primaryKey(),
  ip: varchar('ip', { length: 45 }).notNull(),
  player: varchar('player', { length: 191 }).notNull(),
  etiGameId: varchar('etiGameId', { length: 191 }).notNull(),
  // the last report of the machine, one that stopped reporting is no longer listed
  lastSeenAt: datetime('lastSeenAt', { mode: 'date' }).notNull().defaultNow(),
})

export default playingTable

export type PlayingTable = typeof playingTable.$inferSelect // return type when queried
export type PlayingTableNew = typeof playingTable.$inferInsert // insert type

// Schema for inserting a user - can be used to validate API requests
export const insertPlayingSchema = createInsertSchema(playingTable)
// Schema for selecting a user - can be used to validate API responses

export const selectPlayingSchemaEntry = createSelectSchema(playingTable)

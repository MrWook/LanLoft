import {
  datetime,
  index,
  int,
  mysqlEnum,
  mysqlTable,
  primaryKey,
  varchar,
} from 'drizzle-orm/mysql-core'
import { EtiPlayerSource } from './etiPlayers'
import usersTable from '../users'

// Ties a machine to the LanLoft user who plays on it. It names the machine by its source and key, not by the player's
// id, so it outlives the wipe of the players at the end of a party and finds the machine again at the next one.
export const etiPlayerLinksTable = mysqlTable(
  'etiPlayerLinks',
  {
    source: mysqlEnum('source', EtiPlayerSource).notNull(),
    sourceKey: varchar('sourceKey', { length: 191 }).notNull(),
    userId: int('userId')
      .notNull()
      .references(() => usersTable.id, {
        onDelete: 'cascade',
        onUpdate: 'restrict',
      }),
    linkedAt: datetime('linkedAt', { mode: 'date' }).notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.source, table.sourceKey] }),
    index('etiPlayerLinksUser').on(table.userId),
  ],
)

export default etiPlayerLinksTable

export type EtiPlayerLink = typeof etiPlayerLinksTable.$inferSelect
export type EtiPlayerLinkNew = typeof etiPlayerLinksTable.$inferInsert

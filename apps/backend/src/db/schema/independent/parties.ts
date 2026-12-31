import {
  mysqlTable,
  varchar,
  datetime,
  int,
  json,
} from 'drizzle-orm/mysql-core'
import { sql } from 'drizzle-orm'
import type { PartyRecap } from '@repo/shared/src/api/general/parties/partyRecap.schema'

// One row per archived party: the recap is a snapshot in text and numbers, so nothing of it depends on rows the wipe
// of the next party removes.
export const partiesTable = mysqlTable('parties', {
  id: int('id').autoincrement().primaryKey(),
  name: varchar('name', { length: 255 }).notNull(),
  start: datetime('start', { mode: 'date' }).notNull(),
  end: datetime('end', { mode: 'date' }).notNull(),
  recap: json('recap').$type<PartyRecap>().notNull(),
  createdAt: datetime('createdAt', { mode: 'date' })
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`),
})

export default partiesTable

export type PartiesTable = typeof partiesTable.$inferSelect // return type when queried
export type PartiesTableNew = typeof partiesTable.$inferInsert // insert type

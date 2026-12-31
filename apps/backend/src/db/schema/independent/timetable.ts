import {
  mysqlTable,
  varchar,
  longtext,
  datetime,
  int,
} from 'drizzle-orm/mysql-core'
import { sql } from 'drizzle-orm'
import { createInsertSchema, createSelectSchema } from 'drizzle-orm/typebox'
import { Type } from '@fastify/type-provider-typebox'

export const timetableTable = mysqlTable('timetable', {
  id: int('id').autoincrement().primaryKey(),
  title: varchar('title', { length: 191 }).notNull(),
  details: longtext('details').notNull().default(''),
  start: datetime('start', { mode: 'date' }).notNull(),
  end: datetime('end', { mode: 'date' }).notNull(),
  // The database sets it on insert and on every change, so the ics feed can tell a client which entries changed.
  updatedAt: datetime('updatedAt', { mode: 'date', fsp: 3 })
    .notNull()
    .default(sql`CURRENT_TIMESTAMP(3)`)
    .$onUpdate(() => sql`CURRENT_TIMESTAMP(3)`),
})

export default timetableTable

export type TimetableTable = typeof timetableTable.$inferSelect // return type when queried
export type TimetableTableNew = typeof timetableTable.$inferInsert // insert type

// Schema for inserting a user - can be used to validate API requests
export const insertTimetableTableSchema = createInsertSchema(timetableTable, {
  start: Type.String({ format: 'date-time' }),
  end: Type.String({ format: 'date-time' }),
})
// Schema for selecting a user - can be used to validate API responses
export const timetableEntry = createSelectSchema(timetableTable, {
  start: Type.String({ format: 'date-time' }),
  end: Type.String({ format: 'date-time' }),
})

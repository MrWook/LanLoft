import {
  mysqlTable,
  varchar,
  longtext,
  datetime,
  int,
} from 'drizzle-orm/mysql-core'
import { createInsertSchema, createSelectSchema } from 'drizzle-typebox'
import { Type, type Static } from '@fastify/type-provider-typebox'

export const timetableTable = mysqlTable('timetable', {
  id: int('id').autoincrement().primaryKey(),
  title: varchar('title', { length: 191 }).notNull(),
  details: longtext('details').default('NULL'),
  start: datetime('start', { mode: 'date' }).notNull(),
  end: datetime('end', { mode: 'date' }).notNull(),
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
export type TimetableEntry = Static<typeof timetableEntry>

export const timetablePayload = Type.Array(timetableEntry)
export type TimetablePayload = Static<typeof timetablePayload>

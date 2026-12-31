import { mysqlTable, int, varchar, datetime } from 'drizzle-orm/mysql-core'

// How a series of duty shifts was made. The shifts link to it through dutyShifts.seriesId. The row stays when its
// shifts were deleted one by one; deleting the series removes it, and so does the wipe, after the shifts.
const dutyShiftSeriesTable = mysqlTable('dutyShiftSeries', {
  id: int('id').autoincrement().primaryKey(),
  title: varchar('title', { length: 64 }).notNull(),
  note: varchar('note', { length: 255 }),
  firstStart: datetime('firstStart', { mode: 'date' }).notNull(),
  lastStart: datetime('lastStart', { mode: 'date' }).notNull(),
  durationMinutes: int('durationMinutes').notNull(),
  intervalMinutes: int('intervalMinutes').notNull(),
})

export default dutyShiftSeriesTable

export type DutyShiftSeriesTable = typeof dutyShiftSeriesTable.$inferSelect // return type when queried
export type DutyShiftSeriesTableNew = typeof dutyShiftSeriesTable.$inferInsert // insert type

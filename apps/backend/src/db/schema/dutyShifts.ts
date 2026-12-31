import {
  mysqlTable,
  int,
  varchar,
  datetime,
  index,
} from 'drizzle-orm/mysql-core'
import usersTable from './users'

// The shifts of the orga duty rota. The shift of a deleted user stays, unassigned.
const dutyShiftsTable = mysqlTable(
  'dutyShifts',
  {
    id: int('id').autoincrement().primaryKey(),
    title: varchar('title', { length: 64 }).notNull(),
    userId: int('userId').references(() => usersTable.id, {
      onDelete: 'set null',
      onUpdate: 'restrict',
    }),
    start: datetime('start', { mode: 'date' }).notNull(),
    end: datetime('end', { mode: 'date' }).notNull(),
    note: varchar('note', { length: 255 }),
    // Set while the holder offers the shift for someone else to take
    offeredAt: datetime('offeredAt', { mode: 'date' }),
    // The holder the reminder before the start went to, so a shift that changes hands is reminded again
    remindedUserId: int('remindedUserId').references(() => usersTable.id, {
      onDelete: 'set null',
      onUpdate: 'restrict',
    }),
    // Set once the orga was told that the shift has no holder shortly before its start
    unheldNotifiedAt: datetime('unheldNotifiedAt', { mode: 'date' }),
  },
  (table) => [
    index('dutyShifts_userId_idx').on(table.userId),
    index('dutyShifts_start_idx').on(table.start),
  ],
)

export default dutyShiftsTable

export type DutyShiftsTable = typeof dutyShiftsTable.$inferSelect // return type when queried
export type DutyShiftsTableNew = typeof dutyShiftsTable.$inferInsert // insert type

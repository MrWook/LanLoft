import { mysqlTable, int, datetime, primaryKey } from 'drizzle-orm/mysql-core'
import timetableTable from './independent/timetable'
import usersTable from './users'

// The attendees who want to hear before an entry starts. The key holds a user to one reminder per entry.
const timetableRemindersTable = mysqlTable(
  'timetableReminders',
  {
    timetableId: int('timetableId')
      .notNull()
      .references(() => timetableTable.id, {
        onDelete: 'cascade',
        onUpdate: 'restrict',
      }),
    userId: int('userId')
      .notNull()
      .references(() => usersTable.id, {
        onDelete: 'cascade',
        onUpdate: 'restrict',
      }),
    // the start the reminder was sent for: an entry that moves later differs from it and fires again
    sentFor: datetime('sentFor', { mode: 'date' }),
  },
  (table) => [primaryKey({ columns: [table.timetableId, table.userId] })],
)

export default timetableRemindersTable

export type TimetableRemindersTable =
  typeof timetableRemindersTable.$inferSelect

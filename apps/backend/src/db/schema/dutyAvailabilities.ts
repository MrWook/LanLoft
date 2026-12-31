import {
  mysqlTable,
  int,
  varchar,
  datetime,
  index,
} from 'drizzle-orm/mysql-core'
import usersTable from './users'

// The time ranges in which a helper can take a duty shift. Only the available times are stored, anything else is
// unknown. A save replaces the ranges of the user as a whole; the wipe empties the table with the party.
const dutyAvailabilitiesTable = mysqlTable(
  'dutyAvailabilities',
  {
    id: int('id').autoincrement().primaryKey(),
    userId: int('userId')
      .notNull()
      .references(() => usersTable.id, {
        onDelete: 'cascade',
        onUpdate: 'restrict',
      }),
    start: datetime('start', { mode: 'date' }).notNull(),
    end: datetime('end', { mode: 'date' }).notNull(),
    note: varchar('note', { length: 100 }),
  },
  (table) => [index('dutyAvailabilities_userId_idx').on(table.userId)],
)

export default dutyAvailabilitiesTable

export type DutyAvailabilitiesTable =
  typeof dutyAvailabilitiesTable.$inferSelect // return type when queried
export type DutyAvailabilitiesTableNew =
  typeof dutyAvailabilitiesTable.$inferInsert // insert type

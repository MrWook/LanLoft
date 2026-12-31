import { mysqlTable, int, varchar } from 'drizzle-orm/mysql-core'
import usersTable from './users'

// The free text of a helper about what they prefer to do, saved together with their availability ranges. The wipe
// empties the table with the party.
const dutyPreferencesTable = mysqlTable('dutyPreferences', {
  userId: int('userId')
    .primaryKey()
    .references(() => usersTable.id, {
      onDelete: 'cascade',
      onUpdate: 'restrict',
    }),
  text: varchar('text', { length: 300 }).notNull(),
})

export default dutyPreferencesTable

export type DutyPreferencesTable = typeof dutyPreferencesTable.$inferSelect // return type when queried
export type DutyPreferencesTableNew = typeof dutyPreferencesTable.$inferInsert // insert type

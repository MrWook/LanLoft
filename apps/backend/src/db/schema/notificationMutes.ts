import { mysqlTable, int, varchar, primaryKey } from 'drizzle-orm/mysql-core'
import usersTable from './users'

// The notification areas a user turned off. Without a row an area is on, so a new area reaches everyone.
const notificationMutesTable = mysqlTable(
  'notificationMutes',
  {
    userId: int('userId')
      .notNull()
      .references(() => usersTable.id, {
        onDelete: 'cascade',
        onUpdate: 'restrict',
      }),
    area: varchar('area', { length: 32 }).notNull(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.area] })],
)

export default notificationMutesTable

export type NotificationMutesTable = typeof notificationMutesTable.$inferSelect
export type NotificationMutesTableNew =
  typeof notificationMutesTable.$inferInsert

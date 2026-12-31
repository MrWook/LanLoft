import { mysqlTable, int, varchar } from 'drizzle-orm/mysql-core'
import usersTable from './users'

// A player's own home page layout. Without a row the player follows the party's default order and hides nothing.
// Both columns hold the names of the home sections comma separated.
const homeLayoutsTable = mysqlTable('homeLayouts', {
  userId: int('userId')
    .primaryKey()
    .references(() => usersTable.id, {
      onDelete: 'cascade',
      onUpdate: 'restrict',
    }),
  // null follows the default order
  sectionOrder: varchar('sectionOrder', { length: 512 }),
  hiddenSections: varchar('hiddenSections', { length: 512 })
    .notNull()
    .default(''),
})

export default homeLayoutsTable

export type HomeLayoutsTable = typeof homeLayoutsTable.$inferSelect
export type HomeLayoutsTableNew = typeof homeLayoutsTable.$inferInsert

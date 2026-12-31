import { mysqlTable, int, varchar, index } from 'drizzle-orm/mysql-core'
import foodRunsTable from './foodRuns'
import usersTable from '../users'

// The dishes of a run, with their price in cents. The host edits them and the participants add dishes too, only while
// the run is open. addedByUserId records who added a dish (null for the host's dishes from create and edit, and when
// the user is deleted).
const foodRunMenuItemsTable = mysqlTable(
  'foodRunMenuItems',
  {
    id: int('id').autoincrement().primaryKey(),
    foodRunId: int('foodRunId')
      .notNull()
      .references(() => foodRunsTable.id, {
        onDelete: 'cascade',
        onUpdate: 'restrict',
      }),
    name: varchar('name', { length: 191 }).notNull(),
    price: int('price').notNull(),
    addedByUserId: int('addedByUserId').references(() => usersTable.id, {
      onDelete: 'set null',
      onUpdate: 'restrict',
    }),
  },
  (table) => [index('foodRunMenuItems_foodRunId_idx').on(table.foodRunId)],
)

export default foodRunMenuItemsTable

export type FoodRunMenuItemsTable = typeof foodRunMenuItemsTable.$inferSelect // return type when queried
export type FoodRunMenuItemsTableNew = typeof foodRunMenuItemsTable.$inferInsert // insert type

import { mysqlTable, int, varchar, index } from 'drizzle-orm/mysql-core'
import foodRunsTable from './foodRuns'

// The dishes of a run, with their price in cents. Only the host edits them, and only while the run is open.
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
  },
  (table) => [index('foodRunMenuItems_foodRunId_idx').on(table.foodRunId)],
)

export default foodRunMenuItemsTable

export type FoodRunMenuItemsTable = typeof foodRunMenuItemsTable.$inferSelect // return type when queried
export type FoodRunMenuItemsTableNew = typeof foodRunMenuItemsTable.$inferInsert // insert type

import { mysqlTable, int, varchar, index } from 'drizzle-orm/mysql-core'
import restaurantsTable from './restaurants'

// The dishes of a restaurant, with their price in cents
const restaurantMenuItemsTable = mysqlTable(
  'restaurantMenuItems',
  {
    id: int('id').autoincrement().primaryKey(),
    restaurantId: int('restaurantId')
      .notNull()
      .references(() => restaurantsTable.id, {
        onDelete: 'cascade',
        onUpdate: 'restrict',
      }),
    name: varchar('name', { length: 191 }).notNull(),
    price: int('price').notNull(),
  },
  (table) => [
    index('restaurantMenuItems_restaurantId_idx').on(table.restaurantId),
  ],
)

export default restaurantMenuItemsTable

export type RestaurantMenuItemsTable =
  typeof restaurantMenuItemsTable.$inferSelect // return type when queried
export type RestaurantMenuItemsTableNew =
  typeof restaurantMenuItemsTable.$inferInsert // insert type

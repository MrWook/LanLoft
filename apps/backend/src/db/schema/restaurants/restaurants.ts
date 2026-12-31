import {
  mysqlTable,
  int,
  varchar,
  datetime,
  uniqueIndex,
} from 'drizzle-orm/mysql-core'
import {
  RESTAURANT_NAME_MAX_LENGTH,
  RESTAURANT_PHONE_MAX_LENGTH,
} from '@repo/shared/src/api/general/restaurants/restaurant.schema'

// A restaurant that food runs start from. It belongs to no party and outlives the wipe. The unique name compares
// through the collation, so "pizza roma" is taken by "Pizza Roma".
const restaurantsTable = mysqlTable(
  'restaurants',
  {
    id: int('id').autoincrement().primaryKey(),
    name: varchar('name', { length: RESTAURANT_NAME_MAX_LENGTH }).notNull(),
    phone: varchar('phone', { length: RESTAURANT_PHONE_MAX_LENGTH }),
    // Milliseconds, so two writes within a second differ and the version check of a save sees the other one.
    updatedAt: datetime('updatedAt', { mode: 'date', fsp: 3 }).notNull(),
  },
  (table) => [uniqueIndex('restaurants_name_unique').on(table.name)],
)

export default restaurantsTable

export type RestaurantsTable = typeof restaurantsTable.$inferSelect // return type when queried
export type RestaurantsTableNew = typeof restaurantsTable.$inferInsert // insert type

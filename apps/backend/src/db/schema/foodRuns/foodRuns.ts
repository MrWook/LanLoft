import {
  mysqlTable,
  int,
  varchar,
  text,
  datetime,
  mysqlEnum,
  index,
} from 'drizzle-orm/mysql-core'
import {
  FOOD_RUN_TITLE_MAX_LENGTH,
  FoodRunStatus,
} from '@repo/shared/src/api/general/foodRuns/foodRunTypes'
import usersTable from '../users'
import restaurantsTable from '../restaurants/restaurants'

// A food run: the host collects the orders of the attendees until the deadline and fetches the food. A deleted host
// leaves the run without one, so its participants still get their refund on a cancel.
const foodRunsTable = mysqlTable(
  'foodRuns',
  {
    id: int('id').autoincrement().primaryKey(),
    title: varchar('title', { length: FOOD_RUN_TITLE_MAX_LENGTH }).notNull(),
    description: text('description').notNull(),
    hostUserId: int('hostUserId').references(() => usersTable.id, {
      onDelete: 'set null',
      onUpdate: 'restrict',
    }),
    // The restaurant the run started from, if any. Removing the restaurant leaves the run as it is.
    restaurantId: int('restaurantId').references(() => restaurantsTable.id, {
      onDelete: 'set null',
      onUpdate: 'restrict',
    }),
    deadline: datetime('deadline', { mode: 'date' }).notNull(),
    status: mysqlEnum('status', FoodRunStatus).notNull(),
    createdAt: datetime('createdAt', { mode: 'date' }).notNull(),
    orderedAt: datetime('orderedAt', { mode: 'date' }),
    deliveredAt: datetime('deliveredAt', { mode: 'date' }),
  },
  (table) => [
    index('foodRuns_hostUserId_idx').on(table.hostUserId),
    index('foodRuns_restaurantId_idx').on(table.restaurantId),
  ],
)

export default foodRunsTable

export type FoodRunsTable = typeof foodRunsTable.$inferSelect // return type when queried
export type FoodRunsTableNew = typeof foodRunsTable.$inferInsert // insert type

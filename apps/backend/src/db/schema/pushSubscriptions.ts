import {
  mysqlTable,
  int,
  varchar,
  datetime,
  uniqueIndex,
  index,
} from 'drizzle-orm/mysql-core'
import usersTable from './users'

// One row per browser a user turned notifications on in. The endpoint identifies the browser, so a browser that
// another user subscribes in moves to that user.
const pushSubscriptionsTable = mysqlTable(
  'pushSubscriptions',
  {
    id: int('id').primaryKey().autoincrement(),
    userId: int('userId')
      .notNull()
      .references(() => usersTable.id, {
        onDelete: 'cascade',
        onUpdate: 'restrict',
      }),
    endpoint: varchar('endpoint', { length: 512 }).notNull(),
    p256dh: varchar('p256dh', { length: 191 }).notNull(),
    auth: varchar('auth', { length: 191 }).notNull(),
    createdAt: datetime('createdAt').notNull(),
  },
  (table) => [
    uniqueIndex('pushSubscriptions_endpoint_unique').on(table.endpoint),
    index('pushSubscriptions_userId_idx').on(table.userId),
  ],
)

export default pushSubscriptionsTable

export type PushSubscriptionsTable = typeof pushSubscriptionsTable.$inferSelect // return type when queried
export type PushSubscriptionsTableNew =
  typeof pushSubscriptionsTable.$inferInsert // insert type

import {
  mysqlTable,
  int,
  datetime,
  mysqlEnum,
  index,
  primaryKey,
} from 'drizzle-orm/mysql-core'
import { FoodRunPayment } from '@repo/shared/src/api/general/foodRuns/foodRunTypes'
import foodRunsTable from './foodRuns'
import usersTable from '../users'

// Who takes part in a run and how they pay. chargedAmount is the share booked from the balance when the host sent the
// run, null for a cash payer or before the send.
const foodRunParticipantsTable = mysqlTable(
  'foodRunParticipants',
  {
    foodRunId: int('foodRunId')
      .notNull()
      .references(() => foodRunsTable.id, {
        onDelete: 'cascade',
        onUpdate: 'restrict',
      }),
    userId: int('userId')
      .notNull()
      .references(() => usersTable.id, {
        onDelete: 'cascade',
        onUpdate: 'restrict',
      }),
    payment: mysqlEnum('payment', FoodRunPayment).notNull(),
    paidAt: datetime('paidAt', { mode: 'date' }),
    chargedAmount: int('chargedAmount'),
  },
  (table) => [
    primaryKey({ columns: [table.foodRunId, table.userId] }),
    index('foodRunParticipants_userId_idx').on(table.userId),
  ],
)

export default foodRunParticipantsTable

export type FoodRunParticipantsTable =
  typeof foodRunParticipantsTable.$inferSelect // return type when queried
export type FoodRunParticipantsTableNew =
  typeof foodRunParticipantsTable.$inferInsert // insert type

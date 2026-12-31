import {
  mysqlTable,
  int,
  datetime,
  index,
  mysqlEnum,
} from 'drizzle-orm/mysql-core'
import { BalanceTransactionKind } from '@repo/shared/src/api/general/orders/orderTypes'
import usersTable from '../users'
import ordersTable from './orders'
import foodRunsTable from '../foodRuns/foodRuns'

// A booking on a user's balance, which is the sum of their amounts. A deleted user's transactions stay for the report,
// without the user; so do the ones a deleted order or a deleted staff user caused. MariaDB refuses a check constraint on
// a column whose foreign key sets null, so the repository keeps the sign of the amount.
export const balanceTransactionsTable = mysqlTable(
  'balanceTransactions',
  {
    id: int('id').autoincrement().primaryKey(),
    userId: int('userId').references(() => usersTable.id, {
      onDelete: 'set null',
      onUpdate: 'restrict',
    }),
    // cents: a top-up and a refund are positive, a payout and a payment negative
    amount: int('amount').notNull(),
    kind: mysqlEnum('kind', BalanceTransactionKind).notNull(),
    // the order a payment or refund belongs to
    orderId: int('orderId').references(() => ordersTable.id, {
      onDelete: 'set null',
      onUpdate: 'restrict',
    }),
    // the food run a payment, credit or refund belongs to
    foodRunId: int('foodRunId').references(() => foodRunsTable.id, {
      onDelete: 'set null',
      onUpdate: 'restrict',
    }),
    // the staff user who booked a top-up or payout
    createdByUserId: int('createdByUserId').references(() => usersTable.id, {
      onDelete: 'set null',
      onUpdate: 'restrict',
    }),
    createdAt: datetime('createdAt', { mode: 'date' }).notNull(),
  },
  (table) => [
    // The user first serves the foreign key; the time and the id then serve the order and the cursor of the history's pages
    index('balanceTransactions_userId_createdAt_id_idx').on(
      table.userId,
      table.createdAt,
      table.id,
    ),
    index('balanceTransactions_orderId_idx').on(table.orderId),
    index('balanceTransactions_foodRunId_idx').on(table.foodRunId),
  ],
)

export default balanceTransactionsTable

export type BalanceTransactionsTable =
  typeof balanceTransactionsTable.$inferSelect // return type when queried
export type BalanceTransactionsTableNew =
  typeof balanceTransactionsTable.$inferInsert // insert type

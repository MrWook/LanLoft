import {
  mysqlTable,
  int,
  varchar,
  datetime,
  index,
  mysqlEnum,
  boolean,
} from 'drizzle-orm/mysql-core'
import { createInsertSchema, createSelectSchema } from 'drizzle-orm/typebox'
import { relations } from 'drizzle-orm/_relations'
import { OrderStatus } from '@repo/shared/src/api/general/orders/orderTypes'
import usersTable from '../users'
import orderItemsTable from './orderItems'
import paymentMethodsTable from './paymentMethods'

export const ordersTable = mysqlTable(
  'orders',
  {
    id: int('id').autoincrement().primaryKey(),
    // a deleted user's orders stay for the report, without a user
    userId: int('userId').references(() => usersTable.id, {
      onDelete: 'set null',
      onUpdate: 'restrict',
    }),
    // a payment method that orders use can't be deleted, it is switched inactive instead
    paymentMethodId: int('paymentMethodId')
      .notNull()
      .references(() => paymentMethodsTable.id, {
        onDelete: 'restrict',
        onUpdate: 'restrict',
      }),
    status: mysqlEnum('status', OrderStatus)
      .notNull()
      .default(OrderStatus.ORDERED),
    // blocks only the attendee's cancel
    isLocked: boolean('isLocked').notNull().default(false),
    isPaid: boolean('isPaid').notNull().default(false),
    note: varchar('note', { length: 191 }).notNull().default(''),
    createdAt: datetime('createdAt', { mode: 'date' }).notNull(),
    statusChangedAt: datetime('statusChangedAt', { mode: 'date' }).notNull(),
    // When the order was last handed out (done), null while it never was. Going back to ready keeps it, so the counter
    // that rejects such an order afterwards is told its items left the counter already.
    handedOutAt: datetime('handedOutAt', { mode: 'date' }),
  },
  (table) => [
    index('paymentMethodId').on(table.paymentMethodId),
    index('orders_userId_idx').on(table.userId),
    index('orders_status_idx').on(table.status),
  ],
)

export const ordersRelations = relations(ordersTable, ({ one, many }) => ({
  user: one(usersTable, {
    fields: [ordersTable.userId],
    references: [usersTable.id],
  }),
  paymentMethod: one(paymentMethodsTable, {
    fields: [ordersTable.paymentMethodId],
    references: [paymentMethodsTable.id],
  }),
  orderItems: many(orderItemsTable),
}))

export default ordersTable

export type OrdersTable = typeof ordersTable.$inferSelect // return type when queried
export type OrdersTableNew = typeof ordersTable.$inferInsert // insert type

// Schema for inserting a user - can be used to validate API requests
export const insertOrdersSchema = createInsertSchema(ordersTable)
// Schema for selecting a user - can be used to validate API responses

export const selectOrdersSchemaEntry = createSelectSchema(ordersTable)

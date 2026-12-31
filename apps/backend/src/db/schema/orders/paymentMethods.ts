import {
  mysqlTable,
  varchar,
  int,
  boolean,
  mysqlEnum,
} from 'drizzle-orm/mysql-core'
import { createInsertSchema, createSelectSchema } from 'drizzle-orm/typebox'
import { relations } from 'drizzle-orm/_relations'
import { PaymentMethodKind } from '@repo/shared/src/api/general/orders/orderTypes'
import ordersTable from './orders'

export const paymentMethodsTable = mysqlTable('paymentMethods', {
  id: int('id').autoincrement().primaryKey(),
  name: varchar('name', { length: 191 }).notNull(),
  isActive: boolean('isActive').notNull().default(true),
  // a balance method is paid from the attendee's balance, a manual one by hand at the counter
  kind: mysqlEnum('kind', PaymentMethodKind)
    .notNull()
    .default(PaymentMethodKind.MANUAL),
})

export const paymentMethodsRelations = relations(
  paymentMethodsTable,
  ({ many }) => ({
    orders: many(ordersTable),
  }),
)

export default paymentMethodsTable

export type PaymentMethodsTable = typeof paymentMethodsTable.$inferSelect // return type when queried
export type PaymentMethodsTableNew = typeof paymentMethodsTable.$inferInsert // insert type

// Schema for inserting a user - can be used to validate API requests
export const insertPaymentMethodsSchema =
  createInsertSchema(paymentMethodsTable)
// Schema for selecting a user - can be used to validate API responses
export const selectPaymentMethodsSchemaEntry =
  createSelectSchema(paymentMethodsTable)

import { mysqlTable, varchar, int, boolean } from 'drizzle-orm/mysql-core'
import { createInsertSchema, createSelectSchema } from 'drizzle-typebox'
import { Type } from '@fastify/type-provider-typebox'
import { relations } from 'drizzle-orm/relations'
import ordersTable from './orders'

export const paymentMethodsTable = mysqlTable('paymentMethods', {
  id: int('id').autoincrement().primaryKey(),
  name: varchar('name', { length: 191 }).notNull(),
  active: boolean('active').notNull(),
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
export const selectPaymentMethodsSchema = Type.Array(
  createSelectSchema(paymentMethodsTable),
)

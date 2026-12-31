import {
  mysqlTable,
  int,
  tinyint,
  text,
  datetime,
  index,
  mysqlEnum,
  serial,
} from 'drizzle-orm/mysql-core'
import { createInsertSchema, createSelectSchema } from 'drizzle-typebox'
import { Type } from '@fastify/type-provider-typebox'
import { relations } from 'drizzle-orm/relations'
import orderItemsTable from './orderItems'
import paymentMethodsTable from './paymentMethods'

export enum OrderStatus {
  ORDERED = 'ordered',
  READY = 'ready',
  DONE = 'done',
  REJECTED = 'rejected',
  CANCELED = 'canceled',
}

const statusArray = Object.values(OrderStatus) as [string, ...string[]]
export const ordersTable = mysqlTable(
  'orders',
  {
    id: serial('id').autoincrement(),

    userId: int('userId'),
    paymentMethodId: int('paymentMethodId').references(
      () => paymentMethodsTable.id,
      {
        onDelete: 'set null',
        onUpdate: 'restrict',
      },
    ),
    status: mysqlEnum('status', statusArray),
    isLocked: tinyint('isLocked').default(0).notNull(),
    isPaid: tinyint('isPaid').default(0).notNull(),
    description: text('description').notNull(),
    createdAt: datetime('createdAt', { mode: 'string' }).notNull(),
  },
  (table) => {
    return {
      paymentMethodId: index('paymentMethodId').on(table.paymentMethodId),
    }
  },
)

export const ordersRelations = relations(ordersTable, ({ one, many }) => ({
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

export const selectOrdersSchema = Type.Array(createSelectSchema(ordersTable))

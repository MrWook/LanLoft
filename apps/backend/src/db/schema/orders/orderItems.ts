import { mysqlTable, int, index } from 'drizzle-orm/mysql-core'
import { createInsertSchema, createSelectSchema } from 'drizzle-typebox'
import { Type } from '@fastify/type-provider-typebox'
import { relations } from 'drizzle-orm/relations'
import orderTable from './orders'
import itemsTable from './items'
import itemGroupsTable from './itemGroups'

export const orderItemsTable = mysqlTable(
  'orderItems',
  {
    id: int('id').autoincrement().primaryKey(),
    orderId: int('orderId')
      .notNull()
      .references(() => orderTable.id, {
        onDelete: 'cascade',
        onUpdate: 'cascade',
      }),
    itemId: int('itemId').references(() => itemsTable.id, {
      onDelete: 'set null',
      onUpdate: 'restrict',
    }),
    itemGroupId: int('itemGroupId').references(() => itemGroupsTable.id, {
      onDelete: 'set null',
      onUpdate: 'restrict',
    }),
    quantity: int('quantity').notNull(),
    price: int('price').notNull(),
  },
  (table) => {
    return {
      orderId: index('orderId').on(table.orderId),
      itemId: index('itemId').on(table.itemId),
      itemGroupId: index('itemGroupId').on(table.itemGroupId),
    }
  },
)

export const orderItemsRelations = relations(orderItemsTable, ({ one }) => ({
  item_group: one(itemGroupsTable, {
    fields: [orderItemsTable.itemGroupId],
    references: [itemGroupsTable.id],
  }),
  item: one(itemsTable, {
    fields: [orderItemsTable.itemId],
    references: [itemsTable.id],
  }),
  order: one(orderTable, {
    fields: [orderItemsTable.orderId],
    references: [orderTable.id],
  }),
}))

export default orderItemsTable

export type OrderItemsTable = typeof orderItemsTable.$inferSelect // return type when queried
export type OrderItemsTableNew = typeof orderItemsTable.$inferInsert // insert type

// Schema for inserting a user - can be used to validate API requests
export const insertOrderItemsSchema = createInsertSchema(orderItemsTable)
// Schema for selecting a user - can be used to validate API responses
export const selectOrderItemsSchema = Type.Array(
  createSelectSchema(orderItemsTable),
)

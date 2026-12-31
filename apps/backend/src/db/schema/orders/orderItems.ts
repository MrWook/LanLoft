import { mysqlTable, int, varchar, json, index } from 'drizzle-orm/mysql-core'
import { createInsertSchema, createSelectSchema } from 'drizzle-orm/typebox'
import { relations } from 'drizzle-orm/_relations'
import type { OrderLineContent } from '@repo/shared/src/api/general/orders/orderCatalog.schema'
import orderTable from './orders'
import itemsTable from './items'
import itemGroupsTable from './itemGroups'
import discountsTable from './discounts'

// The lines of an order: an item or a bundle with its name, price and, for a bundle, its contents as they were when it
// was ordered, so the order stays the same when the item or bundle is changed or deleted. A line names an item or a
// bundle, never both; MariaDB refuses a check constraint on a column whose foreign key sets null, so the repository
// keeps that.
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
    name: varchar('name', { length: 191 }).notNull(),
    quantity: int('quantity').notNull(),
    // cents per unit, what was paid
    price: int('price').notNull(),
    // cents per unit before a discount; the same as the price without one
    listPrice: int('listPrice').notNull(),
    // the discount that set the price, null without one or once the discount is deleted, which leaves the prices
    discountId: int('discountId').references(() => discountsTable.id, {
      onDelete: 'set null',
      onUpdate: 'cascade',
    }),
    // a bundle's items, null for an item
    contents: json('contents').$type<OrderLineContent[]>(),
  },
  (table) => [
    index('orderId').on(table.orderId),
    index('itemId').on(table.itemId),
    index('itemGroupId').on(table.itemGroupId),
    index('discountId').on(table.discountId),
  ],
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
export const selectOrderItemsSchemaEntry = createSelectSchema(orderItemsTable)

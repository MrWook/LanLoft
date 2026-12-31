import {
  mysqlTable,
  varchar,
  int,
  text,
  boolean,
  datetime,
  index,
} from 'drizzle-orm/mysql-core'
import { createInsertSchema, createSelectSchema } from 'drizzle-orm/typebox'
import { relations } from 'drizzle-orm/_relations'
import filesTable from '../independent/files'
import orderItemsTable from './orderItems'
import itemGroupAssociationsTable from './itemGroupAssociations'

export const itemsTable = mysqlTable(
  'items',
  {
    id: int('id').autoincrement().primaryKey(),
    name: varchar('name', { length: 191 }).notNull(),
    // cents
    price: int('price').notNull(),
    // null: unlimited, 0: sold out
    stock: int('stock'),
    // null: no alert; below it a restock alert goes out once
    minStock: int('minStock'),
    // when the stock fell below minStock and the staff was told; stays until the stock is back at the minimum
    // stock must stay declared before this column: the restock UPDATE relies on the SET order, which follows the declaration order
    restockAlertedAt: datetime('restockAlertedAt', { mode: 'date' }),
    description: text('description').notNull(),
    isActive: boolean('isActive').notNull().default(true),
    imageId: int('imageId').references(() => filesTable.id, {
      onDelete: 'restrict',
      onUpdate: 'restrict',
    }),
  },
  (table) => [index('items_imageId_idx').on(table.imageId)],
)

export const itemsRelations = relations(itemsTable, ({ one, many }) => ({
  image: one(filesTable, {
    fields: [itemsTable.imageId],
    references: [filesTable.id],
  }),
  itemGroupAssociations: many(itemGroupAssociationsTable),
  orderItems: many(orderItemsTable),
}))

export default itemsTable

export type ItemsTable = typeof itemsTable.$inferSelect // return type when queried
export type ItemsTableNew = typeof itemsTable.$inferInsert // insert type

// Schema for inserting a user - can be used to validate API requests
export const insertItemsSchema = createInsertSchema(itemsTable)
// Schema for selecting a user - can be used to validate API responses

export const selectItemsSchemaEntry = createSelectSchema(itemsTable)

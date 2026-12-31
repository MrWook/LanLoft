import { mysqlTable, varchar, int, text } from 'drizzle-orm/mysql-core'
import { createInsertSchema, createSelectSchema } from 'drizzle-typebox'
import { Type } from '@fastify/type-provider-typebox'
import { relations } from 'drizzle-orm/relations'
import orderItemsTable from './orderItems'
import itemGroupAssociationsTable from './itemGroupAssociations'

export const itemsTable = mysqlTable('items', {
  id: int('id').autoincrement().primaryKey(),
  name: varchar('name', { length: 191 }).notNull(),
  filePath: varchar('filePath', { length: 191 }),
  price: int('price').notNull(),

  quantity: int('quantity'),
  description: text('description').notNull(),
})

export const itemsRelations = relations(itemsTable, ({ many }) => ({
  itemGroupAssociations: many(itemGroupAssociationsTable),
  orderItems: many(orderItemsTable),
}))

export default itemsTable

export type ItemsTable = typeof itemsTable.$inferSelect // return type when queried
export type ItemsTableNew = typeof itemsTable.$inferInsert // insert type

// Schema for inserting a user - can be used to validate API requests
export const insertItemsSchema = createInsertSchema(itemsTable)
// Schema for selecting a user - can be used to validate API responses

export const selectItemsSchema = Type.Array(createSelectSchema(itemsTable))

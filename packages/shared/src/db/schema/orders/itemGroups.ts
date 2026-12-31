import { mysqlTable, varchar, int, text } from 'drizzle-orm/mysql-core'
import { createInsertSchema, createSelectSchema } from 'drizzle-typebox'
import { Type } from '@fastify/type-provider-typebox'
import { relations } from 'drizzle-orm/relations'
import orderItemsTable from './orderItems'
import itemGroupAssociationsTable from './itemGroupAssociations'

export const itemGroupsTable = mysqlTable('itemGroups', {
  id: int('id').autoincrement().primaryKey(),
  name: varchar('name', { length: 191 }).notNull(),
  filePath: varchar('filePath', { length: 191 }),
  price: int('price').notNull(),
  description: text('description').notNull(),
})

export const itemGroupsRelations = relations(itemGroupsTable, ({ many }) => ({
  itemGroupAssociations: many(itemGroupAssociationsTable),
  orderItems: many(orderItemsTable),
}))

export default itemGroupsTable

export type ItemGroupsTable = typeof itemGroupsTable.$inferSelect // return type when queried
export type ItemGroupsTableNew = typeof itemGroupsTable.$inferInsert // insert type

// Schema for inserting a user - can be used to validate API requests
export const insertItemGroupsSchema = createInsertSchema(itemGroupsTable)
// Schema for selecting a user - can be used to validate API responses
export const selectItemGroupsSchema = Type.Array(
  createSelectSchema(itemGroupsTable),
)

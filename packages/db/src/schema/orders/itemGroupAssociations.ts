import { mysqlTable, int } from 'drizzle-orm/mysql-core'
import { createInsertSchema, createSelectSchema } from 'drizzle-typebox'
import { Type } from '@fastify/type-provider-typebox'
import { relations } from 'drizzle-orm/relations'
import itemsTable from './items'
import itemGroupsTable from './itemGroups'

export const itemGroupAssociationsTable = mysqlTable('itemGroupAssociations', {
  itemId: int('itemId')
    .notNull()
    .references(() => itemsTable.id, {
      onDelete: 'cascade',
      onUpdate: 'cascade',
    }),
  itemGroupId: int('itemGroupId')
    .notNull()
    .references(() => itemGroupsTable.id, {
      onDelete: 'cascade',
      onUpdate: 'cascade',
    }),
})

export const itemGroupAssociationsRelations = relations(
  itemGroupAssociationsTable,
  ({ one }) => ({
    itemGroup: one(itemGroupsTable, {
      fields: [itemGroupAssociationsTable.itemGroupId],
      references: [itemGroupsTable.id],
    }),
    item: one(itemsTable, {
      fields: [itemGroupAssociationsTable.itemId],
      references: [itemsTable.id],
    }),
  }),
)

export default itemGroupAssociationsTable

export type ItemGroupAssociationsTable =
  typeof itemGroupAssociationsTable.$inferSelect // return type when queried
export type ItemGroupAssociationsTableNew =
  typeof itemGroupAssociationsTable.$inferInsert // insert type

// Schema for inserting a user - can be used to validate API requests
export const insertItemGroupAssociationsSchema = createInsertSchema(
  itemGroupAssociationsTable,
)
// Schema for selecting a user - can be used to validate API responses
export const selectItemGroupAssociationsSchema = Type.Array(
  createSelectSchema(itemGroupAssociationsTable),
)

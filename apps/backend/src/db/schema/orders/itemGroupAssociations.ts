import { mysqlTable, int, primaryKey } from 'drizzle-orm/mysql-core'
import { createInsertSchema, createSelectSchema } from 'drizzle-orm/typebox'
import { relations } from 'drizzle-orm/_relations'
import itemsTable from './items'
import itemGroupsTable from './itemGroups'

// The contents of a bundle: how many of an item it holds
export const itemGroupAssociationsTable = mysqlTable(
  'itemGroupAssociations',
  {
    itemGroupId: int('itemGroupId')
      .notNull()
      .references(() => itemGroupsTable.id, {
        onDelete: 'cascade',
        onUpdate: 'cascade',
      }),
    // an item in a bundle can't be deleted, it is taken out of the bundle first
    itemId: int('itemId')
      .notNull()
      .references(() => itemsTable.id, {
        onDelete: 'restrict',
        onUpdate: 'cascade',
      }),
    quantity: int('quantity').notNull().default(1),
  },
  (table) => [primaryKey({ columns: [table.itemGroupId, table.itemId] })],
)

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
export const selectItemGroupAssociationsSchemaEntry = createSelectSchema(
  itemGroupAssociationsTable,
)

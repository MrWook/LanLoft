import { mysqlTable, int, primaryKey } from 'drizzle-orm/mysql-core'
import { createInsertSchema, createSelectSchema } from 'drizzle-orm/typebox'
import { relations } from 'drizzle-orm/_relations'
import itemsTable from './items'
import itemTagsTable from './itemTags'

// The tags of an item
export const itemTagAssociationsTable = mysqlTable(
  'itemTagAssociations',
  {
    // the tags go with their item when it is deleted
    itemId: int('itemId')
      .notNull()
      .references(() => itemsTable.id, {
        onDelete: 'cascade',
        onUpdate: 'cascade',
      }),
    // the tags are never deleted, so no tag is dropped from under an item
    itemTagId: int('itemTagId')
      .notNull()
      .references(() => itemTagsTable.id, {
        onDelete: 'restrict',
        onUpdate: 'cascade',
      }),
  },
  (table) => [primaryKey({ columns: [table.itemId, table.itemTagId] })],
)

export const itemTagAssociationsRelations = relations(
  itemTagAssociationsTable,
  ({ one }) => ({
    item: one(itemsTable, {
      fields: [itemTagAssociationsTable.itemId],
      references: [itemsTable.id],
    }),
    itemTag: one(itemTagsTable, {
      fields: [itemTagAssociationsTable.itemTagId],
      references: [itemTagsTable.id],
    }),
  }),
)

export default itemTagAssociationsTable

export type ItemTagAssociationsTable =
  typeof itemTagAssociationsTable.$inferSelect // return type when queried
export type ItemTagAssociationsTableNew =
  typeof itemTagAssociationsTable.$inferInsert // insert type

export const insertItemTagAssociationsSchema = createInsertSchema(
  itemTagAssociationsTable,
)
export const selectItemTagAssociationsSchemaEntry = createSelectSchema(
  itemTagAssociationsTable,
)

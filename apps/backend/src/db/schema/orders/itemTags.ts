import { mysqlTable, int, varchar, mysqlEnum } from 'drizzle-orm/mysql-core'
import { createInsertSchema, createSelectSchema } from 'drizzle-orm/typebox'
import { relations } from 'drizzle-orm/_relations'
import { ItemTagKind } from '@repo/shared/src/api/general/orders/itemTags'
import itemTagAssociationsTable from './itemTagAssociations'

// The fixed list of tags an item can carry, inserted by the seed and the migration from ITEM_TAGS: the ids are part of
// the code, so there is no auto increment
export const itemTagsTable = mysqlTable('itemTags', {
  id: int('id').primaryKey(),
  key: varchar('key', { length: 32 }).notNull().unique(),
  kind: mysqlEnum('kind', ItemTagKind).notNull(),
})

export const itemTagsRelations = relations(itemTagsTable, ({ many }) => ({
  itemTagAssociations: many(itemTagAssociationsTable),
}))

export default itemTagsTable

export type ItemTagsTable = typeof itemTagsTable.$inferSelect // return type when queried
export type ItemTagsTableNew = typeof itemTagsTable.$inferInsert // insert type

export const insertItemTagsSchema = createInsertSchema(itemTagsTable)
export const selectItemTagsSchemaEntry = createSelectSchema(itemTagsTable)

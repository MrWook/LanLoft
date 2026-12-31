import {
  mysqlTable,
  varchar,
  int,
  text,
  boolean,
  index,
} from 'drizzle-orm/mysql-core'
import { createInsertSchema, createSelectSchema } from 'drizzle-orm/typebox'
import { relations } from 'drizzle-orm/_relations'
import filesTable from '../independent/files'
import orderItemsTable from './orderItems'
import itemGroupAssociationsTable from './itemGroupAssociations'

// The bundles: a price for several items together
export const itemGroupsTable = mysqlTable(
  'itemGroups',
  {
    id: int('id').autoincrement().primaryKey(),
    name: varchar('name', { length: 191 }).notNull(),
    // cents
    price: int('price').notNull(),
    description: text('description').notNull(),
    // on offer by its own flag, whatever the flags of its items
    isActive: boolean('isActive').notNull().default(true),
    imageId: int('imageId').references(() => filesTable.id, {
      onDelete: 'restrict',
      onUpdate: 'restrict',
    }),
  },
  (table) => [index('itemGroups_imageId_idx').on(table.imageId)],
)

export const itemGroupsRelations = relations(
  itemGroupsTable,
  ({ one, many }) => ({
    image: one(filesTable, {
      fields: [itemGroupsTable.imageId],
      references: [filesTable.id],
    }),
    itemGroupAssociations: many(itemGroupAssociationsTable),
    orderItems: many(orderItemsTable),
  }),
)

export default itemGroupsTable

export type ItemGroupsTable = typeof itemGroupsTable.$inferSelect // return type when queried
export type ItemGroupsTableNew = typeof itemGroupsTable.$inferInsert // insert type

// Schema for inserting a user - can be used to validate API requests
export const insertItemGroupsSchema = createInsertSchema(itemGroupsTable)
// Schema for selecting a user - can be used to validate API responses
export const selectItemGroupsSchemaEntry = createSelectSchema(itemGroupsTable)

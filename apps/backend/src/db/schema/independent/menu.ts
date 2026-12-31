import {
  mysqlTable,
  varchar,
  int,
  tinyint,
  foreignKey,
} from 'drizzle-orm/mysql-core'
import { createInsertSchema, createSelectSchema } from 'drizzle-typebox'
import { Type } from '@fastify/type-provider-typebox'
import { relations } from 'drizzle-orm/relations'

export const menuTable = mysqlTable(
  'menu',
  {
    id: int('id').autoincrement().notNull(),

    parentId: int('parentId'),
    title: varchar('title', { length: 191 }).notNull(),
    path: varchar('path', { length: 191 }).notNull(),
    icon: varchar('icon', { length: 191 }).notNull(),
    needPermission: tinyint('needPermission').default(0).notNull(),
    status: tinyint('status').default(0).notNull(),
    shouldBeHiddenInMenu: tinyint('shouldBeHiddenInMenu').default(0).notNull(),
  },
  (table) => {
    return {
      FKParentIdOnId: foreignKey({
        columns: [table.parentId],
        foreignColumns: [table.id],
        name: 'FKParentIdOnId',
      })
        .onUpdate('restrict')
        .onDelete('restrict'),
    }
  },
)

export const menuRelations = relations(menuTable, ({ one, many }) => ({
  menu: one(menuTable, {
    fields: [menuTable.parentId],
    references: [menuTable.id],
    relationName: 'menuParentIdMenuId',
  }),
  menus: many(menuTable, {
    relationName: 'menuParentIdMenuId',
  }),
}))
export default menuTable

export type MenuTable = typeof menuTable.$inferSelect // return type when queried
export type MenuTableNew = typeof menuTable.$inferInsert // insert type

// Schema for inserting a user - can be used to validate API requests
export const insertMenuSchema = createInsertSchema(menuTable)
// Schema for selecting a user - can be used to validate API responses

export const selectMenuSchema = Type.Array(createSelectSchema(menuTable))

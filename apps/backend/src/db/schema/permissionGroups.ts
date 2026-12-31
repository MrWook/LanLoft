import { mysqlTable, varchar, unique, int } from 'drizzle-orm/mysql-core'
import { createInsertSchema, createSelectSchema } from 'drizzle-typebox'
import { Type } from '@fastify/type-provider-typebox'
import { relations } from 'drizzle-orm/relations'
import permissionsTable from './permissions'
import usersTable from './users'

const permissionGroupsTable = mysqlTable(
  'permissionGroups',
  {
    id: int('id').autoincrement().primaryKey(),
    name: varchar('name', { length: 191 }).notNull(),
  },
  (table) => {
    return {
      name: unique('name').on(table.name),
    }
  },
)

export const permissionGroupsRelations = relations(
  permissionGroupsTable,
  ({ many }) => ({
    permissions: many(permissionsTable),
    users: many(usersTable),
  }),
)

export default permissionGroupsTable

export type PermissionGroupsTable = typeof permissionGroupsTable.$inferSelect // return type when queried
export type PermissionGroupsTableNew = typeof permissionGroupsTable.$inferInsert // insert type

// Schema for inserting a user - can be used to validate API requests
export const insertPermissionGroupsSchema = createInsertSchema(
  permissionGroupsTable,
)
// Schema for selecting a user - can be used to validate API responses
export const selectPermissionGroupsSchema = Type.Array(
  createSelectSchema(permissionGroupsTable),
)

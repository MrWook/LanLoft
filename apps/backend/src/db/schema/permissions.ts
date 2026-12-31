import { mysqlTable, varchar, unique, int } from 'drizzle-orm/mysql-core'
import { createInsertSchema, createSelectSchema } from 'drizzle-orm/typebox'
import { relations } from 'drizzle-orm/_relations'
import permissionGroupsTable from './permissionGroups'

const permissionsTable = mysqlTable(
  'permissions',
  {
    id: int('id').autoincrement().primaryKey(),
    routeName: varchar('name', { length: 191 }).notNull(),
    permissionGroupId: int('permissionGroupId')
      .notNull()
      .references(() => permissionGroupsTable.id, {
        onDelete: 'cascade',
        onUpdate: 'restrict',
      }),
  },
  // groups share a permission, each holds it once; the group comes first, as findByGroupId looks it up alone
  (table) => [
    unique('permissionGroupId_routeName').on(
      table.permissionGroupId,
      table.routeName,
    ),
  ],
)

export const permissionGroupsRelations = relations(
  permissionsTable,
  ({ one }) => ({
    permissionGroups: one(permissionGroupsTable, {
      fields: [permissionsTable.permissionGroupId],
      references: [permissionGroupsTable.id],
    }),
  }),
)
export default permissionsTable

export type PermissionsTable = typeof permissionsTable.$inferSelect // return type when queried
export type PermissionsTableNew = typeof permissionsTable.$inferInsert // insert type

// Schema for inserting a user - can be used to validate API requests
export const insertPermissionsSchema = createInsertSchema(permissionsTable)
// Schema for selecting a user - can be used to validate API responses
export const selectPermissionsSchemaEntry = createSelectSchema(permissionsTable)

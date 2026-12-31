import {
  mysqlTable,
  varchar,
  mediumtext,
  boolean,
  mysqlEnum,
  index,
  unique,
  int,
} from 'drizzle-orm/mysql-core'
import {
  createInsertSchema,
  createSelectSchema,
  createUpdateSchema,
} from 'drizzle-typebox'
import { type Static, Type } from '@fastify/type-provider-typebox'
import { relations } from 'drizzle-orm/relations'
import permissionGroupsTable from './permissionGroups'
import gameSearchUsersTable from './gameSearchUsers'

export enum UserStatus {
  REGISTERED = 'registered',
  ACTIVE = 'active',
  BLOCKED = 'blocked',
  DELETED = 'deleted',
}
// this is needed so it has the correct type
const statusArray = Object.values(UserStatus) as [string, ...string[]]
const usersTable = mysqlTable(
  'users',
  {
    id: int('id').autoincrement().primaryKey(),
    username: varchar('username', { length: 191 }).notNull(),
    password: mediumtext('password').notNull(),
    status: mysqlEnum('status', statusArray),
    isSuper: boolean('isSuper').notNull(),
    permissionGroupId: int('permissionGroupId')
      .notNull()
      .references(() => permissionGroupsTable.id, {
        onDelete: 'restrict',
        onUpdate: 'restrict',
      }),
  },
  (table) => {
    // TODO use the new setup everywhere
    return [
      index('status').on(table.status),
      index('permissionGroupId').on(table.permissionGroupId),
      unique('username').on(table.username),
    ]
  },
)

export const usersRelations = relations(usersTable, ({ one, many }) => ({
  gameSearchUsers: many(gameSearchUsersTable),
  permissionGroup: one(permissionGroupsTable, {
    fields: [usersTable.permissionGroupId],
    references: [permissionGroupsTable.id],
  }),
}))

export default usersTable

export type UsersTable = typeof usersTable.$inferSelect
export type UsersTableNew = typeof usersTable.$inferInsert

// Schema for inserting a user - can be used to validate API requests
export const insertUsersSchema = createInsertSchema(usersTable)
// Schema for updating a user - can be used to validate API responses
export const updateUsersSchema = createUpdateSchema(usersTable)
// Schema for selecting a user - can be used to validate API responses
const userSelectEntry = createSelectSchema(usersTable, {
  status: Type.Enum(UserStatus),
})

export const listUserEntry = Type.Omit(userSelectEntry, ['password'])
export type ListUserEntry = Static<typeof listUserEntry>
export const listUsersPayload = Type.Array(listUserEntry)
export type ListUsersPayload = Static<typeof listUsersPayload>

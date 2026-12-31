import {
  mysqlTable,
  varchar,
  serial,
  mediumtext,
  boolean,
  tinyint,
  mysqlEnum,
  datetime,
  index,
  unique,
} from 'drizzle-orm/mysql-core'
import { createInsertSchema, createSelectSchema } from 'drizzle-typebox'
import { Type } from '@fastify/type-provider-typebox'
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
    id: serial('id').autoincrement(),
    username: varchar('username', { length: 191 }).notNull(),
    password: mediumtext('password').notNull(),
    status: mysqlEnum('status', statusArray),
    isSuper: boolean('isSuper').notNull(),
    permissionGroupId: tinyint('permissionGroupId')
      .notNull()
      .references(() => permissionGroupsTable.id, {
        onDelete: 'restrict',
        onUpdate: 'restrict',
      }),
    createdAt: datetime('createdAt', { mode: 'date' }).notNull(),
  },
  (table) => {
    return {
      status: index('status').on(table.status),
      permissionGroupId: index('permissionGroupId').on(table.permissionGroupId),
      username: unique('username').on(table.username),
    }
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

export type UsersTable = typeof usersTable.$inferSelect // return type when queried
export type UsersTableNew = typeof usersTable.$inferInsert // insert type

// Schema for inserting a user - can be used to validate API requests
export const insertUsersSchema = createInsertSchema(usersTable)
// Schema for selecting a user - can be used to validate API responses

export const selectUsersSchema = Type.Array(createSelectSchema(usersTable))

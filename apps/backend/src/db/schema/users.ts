import {
  mysqlTable,
  varchar,
  mediumtext,
  boolean,
  mysqlEnum,
  index,
  unique,
  int,
  datetime,
} from 'drizzle-orm/mysql-core'
import {
  createInsertSchema,
  createSelectSchema,
  createUpdateSchema,
} from 'drizzle-orm/typebox'
import { Type } from '@fastify/type-provider-typebox'
import { relations } from 'drizzle-orm/_relations'
import permissionGroupsTable from './permissionGroups'
import gameSearchUsersTable from './gameSearchUsers'
import { UserStatus } from '@repo/shared/src/api/typeList.schema'
import { QuietHoursMode } from '@repo/shared/src/api/notificationAreas'

// this is needed so it has the correct type
const statusArray = Object.values(UserStatus) as [string, ...string[]]
const quietHoursModeArray = Object.values(QuietHoursMode) as [
  string,
  ...string[],
]
const usersTable = mysqlTable(
  'users',
  {
    id: int('id').autoincrement().primaryKey(),
    username: varchar('username', { length: 191 }).notNull(),
    password: mediumtext('password').notNull(),
    status: mysqlEnum('status', statusArray).notNull(),
    isSuper: boolean('isSuper').notNull(),
    // set when someone else chose the password (the seed, an admin), the user then has to replace it before anything else
    mustChangePassword: boolean('mustChangePassword').notNull().default(false),
    // the tokens carry it from their login, one from before the last change of the password no longer counts; null for
    // a password never changed since the column came
    passwordChangedAt: datetime('passwordChangedAt', { mode: 'date' }),
    // shown instead of the username; its uniqueness against the nicknames and the usernames is checked in
    // UsersRepository, under the name lock, as no index spans both columns
    nickname: varchar('nickname', { length: 32 }),
    clanTag: varchar('clanTag', { length: 8 }),
    // the handles other attendees find the user by in the games
    steam: varchar('steam', { length: 64 }),
    discord: varchar('discord', { length: 64 }),
    battleNet: varchar('battleNet', { length: 64 }),
    epic: varchar('epic', { length: 64 }),
    // when the entrance desk took the money and when the user arrived (null while not)
    paidAt: datetime('paidAt', { mode: 'date' }),
    checkedInAt: datetime('checkedInAt', { mode: 'date' }),
    // marks the fake users of the party simulation, so the archive and the user lists can tell them from real ones
    isSimulated: boolean('isSimulated').notNull().default(false),
    // The user's own quiet hours for the push notifications. The mode default stores no hours, so a change of the
    // default night in the settings reaches the user; custom stores both, off none.
    quietHoursMode: mysqlEnum('quietHoursMode', quietHoursModeArray)
      .notNull()
      .default(QuietHoursMode.DEFAULT),
    quietHoursStart: varchar('quietHoursStart', { length: 5 }),
    quietHoursEnd: varchar('quietHoursEnd', { length: 5 }),
    // A hand-set do not disturb: while this lies ahead, the user counts as in their quiet hours and the presence shows
    // it. Null when it is off; "until I switch it off" is the far date DO_NOT_DISTURB_FOREVER.
    doNotDisturbUntil: datetime('doNotDisturbUntil', { mode: 'date' }),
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
      // the name checks compare through the collation, so they find a nickname by this index
      index('nickname').on(table.nickname),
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
export const userSelectEntry = createSelectSchema(usersTable, {
  status: Type.Enum(UserStatus),
  quietHoursMode: Type.Enum(QuietHoursMode),
})

import {
  mysqlTable,
  int,
  boolean,
  index,
  primaryKey,
} from 'drizzle-orm/mysql-core'
import announcementsTable from './independent/announcements'
import usersTable from './users'

// The recipients of a targeted announcement. Whether an announcement is targeted is stored on the announcement, so one
// whose recipients were all deleted stays targeted instead of going to everyone.
const announcementUsersTable = mysqlTable(
  'announcementUsers',
  {
    announcementId: int('announcementId')
      .notNull()
      .references(() => announcementsTable.id, {
        onDelete: 'cascade',
        onUpdate: 'restrict',
      }),
    userId: int('userId')
      .notNull()
      .references(() => usersTable.id, {
        onDelete: 'cascade',
        onUpdate: 'restrict',
      }),
    // the recipient gets the announcement without a push notification
    isSilent: boolean('isSilent').notNull().default(false),
  },
  (table) => [
    primaryKey({ columns: [table.announcementId, table.userId] }),
    index('announcementUsers_userId_idx').on(table.userId),
  ],
)

export default announcementUsersTable

export type AnnouncementUsersTable = typeof announcementUsersTable.$inferSelect // return type when queried
export type AnnouncementUsersTableNew =
  typeof announcementUsersTable.$inferInsert // insert type

import {
  mysqlTable,
  varchar,
  datetime,
  int,
  index,
} from 'drizzle-orm/mysql-core'

const announcementsTable = mysqlTable(
  'announcements',
  {
    id: int('id').autoincrement().primaryKey(),
    message: varchar('message', { length: 280 }).notNull(),
    createdAt: datetime('createdAt', { mode: 'date' }).notNull(),
  },
  (table) => [index('announcements_createdAt_idx').on(table.createdAt)],
)

export default announcementsTable

export type AnnouncementsTable = typeof announcementsTable.$inferSelect // return type when queried
export type AnnouncementsTableNew = typeof announcementsTable.$inferInsert // insert type

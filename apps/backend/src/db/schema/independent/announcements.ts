import {
  mysqlTable,
  varchar,
  datetime,
  int,
  index,
  boolean,
} from 'drizzle-orm/mysql-core'

const announcementsTable = mysqlTable(
  'announcements',
  {
    id: int('id').autoincrement().primaryKey(),
    message: varchar('message', { length: 280 }).notNull(),
    createdAt: datetime('createdAt', { mode: 'date' }).notNull(),
    // only its recipients in `announcementUsers` see a targeted announcement, everyone sees the others
    isTargeted: boolean('isTargeted').notNull().default(false),
    // the big screen shows the announcement until then, null for one that takes nothing over
    takeoverUntil: datetime('takeoverUntil', { mode: 'date' }),
  },
  (table) => [index('announcements_createdAt_idx').on(table.createdAt)],
)

export default announcementsTable

export type AnnouncementsTable = typeof announcementsTable.$inferSelect // return type when queried
export type AnnouncementsTableNew = typeof announcementsTable.$inferInsert // insert type

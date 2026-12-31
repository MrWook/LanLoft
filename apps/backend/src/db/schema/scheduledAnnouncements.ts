import {
  mysqlTable,
  varchar,
  datetime,
  int,
  mysqlEnum,
  index,
  primaryKey,
} from 'drizzle-orm/mysql-core'
import { AnnouncementTargetKind } from '@repo/shared/src/api/general/announcements/announcementTargets.schema'
import usersTable from './users'

// An announcement of the orga that waits for its time. Sending deletes the row in the transaction that creates the
// announcement, or moves `sendAt` to the next repeat of a repeating one, so two runs never send one twice. One the
// scheduler found too late stays with `missedAt` set.
export const scheduledAnnouncementsTable = mysqlTable(
  'scheduledAnnouncements',
  {
    id: int('id').autoincrement().primaryKey(),
    message: varchar('message', { length: 280 }).notNull(),
    sendAt: datetime('sendAt', { mode: 'date' }).notNull(),
    // how long the announcement takes over the big screen once sent, null for none
    takeoverSeconds: int('takeoverSeconds'),
    // 1..24 hours between two sends, 24 is daily at the same wall clock; null for one that is sent once
    repeatEveryHours: int('repeatEveryHours'),
    // the last time a repeat may go out, the end of the party when null
    repeatUntil: datetime('repeatUntil', { mode: 'date' }),
    // the time the orga set for a repeating entry, whose wall clock a daily repeat keeps: `sendAt` moves with every
    // send, and one that fell into the hour a change to summer time skips is an hour later; null for one sent once
    repeatAnchorAt: datetime('repeatAnchorAt', { mode: 'date' }),
    // the run of the scheduler that found the entry too late to go out (after a downtime or the restore of an older
    // backup) and kept it instead of sending or deleting it, so the orga sees on the announcements page what never went
    // out; null while it waits. A missed entry is never due: it goes out by "send now" or by an edit with a new time.
    missedAt: datetime('missedAt', { mode: 'date' }),
    createdAt: datetime('createdAt', { mode: 'date' }).notNull(),
    // the entry outlives the user who scheduled it
    createdBy: int('createdBy').references(() => usersTable.id, {
      onDelete: 'set null',
      onUpdate: 'restrict',
    }),
  },
  (table) => [index('scheduledAnnouncements_sendAt_idx').on(table.sendAt)],
)

// The recipients are resolved at sending, so a target is only the kind and the id of what it names. There is no
// foreign key to the named row: one that is gone is skipped when sending.
export const scheduledAnnouncementTargetsTable = mysqlTable(
  'scheduledAnnouncementTargets',
  {
    scheduledAnnouncementId: int('scheduledAnnouncementId')
      .notNull()
      .references(() => scheduledAnnouncementsTable.id, {
        onDelete: 'cascade',
        onUpdate: 'restrict',
      }),
    kind: mysqlEnum('kind', AnnouncementTargetKind).notNull(),
    targetId: int('targetId').notNull(),
  },
  (table) => [
    primaryKey({
      columns: [table.scheduledAnnouncementId, table.kind, table.targetId],
    }),
  ],
)

export default scheduledAnnouncementsTable

export type ScheduledAnnouncementsTable =
  typeof scheduledAnnouncementsTable.$inferSelect // return type when queried
export type ScheduledAnnouncementsTableNew =
  typeof scheduledAnnouncementsTable.$inferInsert // insert type

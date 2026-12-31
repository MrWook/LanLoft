import {
  mysqlTable,
  int,
  tinyint,
  varchar,
  datetime,
  mysqlEnum,
  index,
} from 'drizzle-orm/mysql-core'
import {
  HELP_DESK_TEXT_MAX_LENGTH,
  HelpDeskCategory,
} from '@repo/shared/src/api/general/helpDesk/helpDeskFields.schema'
import { HELP_DESK_REPLY_TEXT_MAX_LENGTH } from '@repo/shared/src/api/admin/helpDeskReplies/helpDeskReplies.schema'
import usersTable from './users'
import filesTable from './independent/files'

// The help requests of the attendees. A ticket is open until an orga claims it and closed once it is solved; its status
// follows from claimedByUserId and closedAt. The ticket of a deleted asker goes with them, while one whose claimer was
// deleted is open again. A forgotten-password request may have no asker at all.
const helpDeskTicketsTable = mysqlTable(
  'helpDeskTickets',
  {
    id: int('id').autoincrement().primaryKey(),
    // null for a forgotten-password request, whose asker can't log in
    userId: int('userId').references(() => usersTable.id, {
      onDelete: 'cascade',
      onUpdate: 'restrict',
    }),
    // The name typed into a forgotten-password request, which may match no user. Null for every other ticket.
    claimedName: varchar('claimedName', { length: 64 }),
    category: mysqlEnum('category', HelpDeskCategory).notNull(),
    text: varchar('text', { length: HELP_DESK_TEXT_MAX_LENGTH }).notNull(),
    // the seat of the asker when they filed the ticket, null without one
    seatLabel: varchar('seatLabel', { length: 16 }),
    createdAt: datetime('createdAt', { mode: 'date' }).notNull(),
    // When the ticket joined the queue: the create, or the last release. The reminders count from it.
    queuedAt: datetime('queuedAt', { mode: 'date' }).notNull(),
    // The reminders sent since queuedAt: 0 none, 1 the duty, 2 the orga
    reminderStage: tinyint('reminderStage').notNull().default(0),
    claimedByUserId: int('claimedByUserId').references(() => usersTable.id, {
      onDelete: 'set null',
      onUpdate: 'restrict',
    }),
    claimedAt: datetime('claimedAt', { mode: 'date' }),
    closedAt: datetime('closedAt', { mode: 'date' }),
    // What the orga on duty answered when they closed the ticket, null for a withdrawal or a close without a word
    answer: varchar('answer', { length: HELP_DESK_REPLY_TEXT_MAX_LENGTH }),
    // The picture the asker attached, stored outside the public uploads (see services/helpDesk/helpDeskImages.ts). The
    // file row goes with the picture, which leaves the ticket without one.
    imageFileId: int('imageFileId').references(() => filesTable.id, {
      onDelete: 'set null',
      onUpdate: 'restrict',
    }),
  },
  (table) => [
    index('helpDeskTickets_userId_idx').on(table.userId),
    index('helpDeskTickets_claimedByUserId_idx').on(table.claimedByUserId),
  ],
)

export default helpDeskTicketsTable

export type HelpDeskTicketsTable = typeof helpDeskTicketsTable.$inferSelect // return type when queried
export type HelpDeskTicketsTableNew = typeof helpDeskTicketsTable.$inferInsert // insert type

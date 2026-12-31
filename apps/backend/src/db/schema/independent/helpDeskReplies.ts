import { int, mysqlTable, varchar, index } from 'drizzle-orm/mysql-core'
import {
  HELP_DESK_REPLY_TEXT_MAX_LENGTH,
  HELP_DESK_REPLY_TITLE_MAX_LENGTH,
} from '@repo/shared/src/api/admin/helpDeskReplies/helpDeskReplies.schema'

// The saved answers the orga picks from when closing a help request. They are no party data, so the archive's wipe leaves
// them alone.
export const helpDeskRepliesTable = mysqlTable(
  'helpDeskReplies',
  {
    id: int('id').autoincrement().primaryKey(),
    language: varchar('language', {
      length: 4,
      enum: ['de', 'en'],
    }).notNull(),
    title: varchar('title', {
      length: HELP_DESK_REPLY_TITLE_MAX_LENGTH,
    }).notNull(),
    text: varchar('text', {
      length: HELP_DESK_REPLY_TEXT_MAX_LENGTH,
    }).notNull(),
    // The order the orga put the answers of a language in; a new answer goes to the end of its language.
    position: int('position').notNull(),
  },
  (table) => [index('helpDeskReplies_language_idx').on(table.language)],
)

export default helpDeskRepliesTable

export type HelpDeskRepliesTable = typeof helpDeskRepliesTable.$inferSelect // return type when queried
export type HelpDeskRepliesTableNew = typeof helpDeskRepliesTable.$inferInsert // insert type

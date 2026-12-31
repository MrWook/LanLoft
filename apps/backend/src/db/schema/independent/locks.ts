import { mysqlTable, varchar } from 'drizzle-orm/mysql-core'

// Rows that only exist to be locked: a transaction that locks one with FOR UPDATE makes every other transaction that
// locks the same row wait, also when what they both check is the absence of a row, which no row lock covers.
export const locksTable = mysqlTable('locks', {
  name: varchar('name', { length: 64 }).notNull().primaryKey(),
})

export default locksTable

// Serializes the claims of a username or nickname, which share one namespace, see UsersRepository.withNameLock
export const USER_NAMES_LOCK = 'userNames'

// Serializes the creates of a saved help desk answer, see HelpDeskRepliesRepository.create
export const HELP_DESK_REPLIES_LOCK = 'helpDeskReplies'

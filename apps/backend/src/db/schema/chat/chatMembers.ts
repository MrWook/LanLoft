import { mysqlTable, int, datetime, primaryKey } from 'drizzle-orm/mysql-core'
import usersTable from '../users'
import chatConversationsTable from './chatConversations'

// The members of a chat group or direct message. A room has no member rows, everyone may read it.
const chatMembersTable = mysqlTable(
  'chatMembers',
  {
    conversationId: int('conversationId')
      .notNull()
      .references(() => chatConversationsTable.id, {
        onDelete: 'cascade',
        onUpdate: 'restrict',
      }),
    userId: int('userId')
      .notNull()
      .references(() => usersTable.id, {
        onDelete: 'cascade',
        onUpdate: 'restrict',
      }),
    // the last message the member has seen; the messages after it count as unread
    lastReadMessageId: int('lastReadMessageId'),
    joinedAt: datetime('joinedAt', { mode: 'date' }).notNull(),
    // when the member opened a direct message; until its first chat message only an opener lists it
    openedAt: datetime('openedAt', { mode: 'date' }),
  },
  (table) => [primaryKey({ columns: [table.conversationId, table.userId] })],
)

export default chatMembersTable

export type ChatMembersTable = typeof chatMembersTable.$inferSelect // return type when queried
export type ChatMembersTableNew = typeof chatMembersTable.$inferInsert // insert type

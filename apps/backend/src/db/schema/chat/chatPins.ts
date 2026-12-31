import { mysqlTable, int, datetime } from 'drizzle-orm/mysql-core'
import usersTable from '../users'
import chatConversationsTable from './chatConversations'
import chatMessagesTable from './chatMessages'

// The messages that the staff, the owner of a chat group or a person of a direct message pinned, at most
// CHAT_PIN_LIMIT per conversation (the repository counts them under a lock on the conversation).
const chatPinsTable = mysqlTable('chatPins', {
  id: int('id').autoincrement().primaryKey(),
  conversationId: int('conversationId')
    .notNull()
    .references(() => chatConversationsTable.id, {
      onDelete: 'cascade',
      onUpdate: 'restrict',
    }),
  // a message has one pin at most
  messageId: int('messageId')
    .notNull()
    .unique()
    .references(() => chatMessagesTable.id, {
      onDelete: 'cascade',
      onUpdate: 'restrict',
    }),
  // the pin outlives the user who set it
  pinnedBy: int('pinnedBy').references(() => usersTable.id, {
    onDelete: 'set null',
    onUpdate: 'restrict',
  }),
  pinnedAt: datetime('pinnedAt', { mode: 'date' }).notNull(),
})

export default chatPinsTable

export type ChatPinsTable = typeof chatPinsTable.$inferSelect // return type when queried
export type ChatPinsTableNew = typeof chatPinsTable.$inferInsert // insert type

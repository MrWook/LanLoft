import { mysqlTable, int, primaryKey, index } from 'drizzle-orm/mysql-core'
import usersTable from '../users'
import chatMessagesTable from './chatMessages'

// The users a message mentions, for the mention badge and the mention push
const chatMentionsTable = mysqlTable(
  'chatMentions',
  {
    messageId: int('messageId')
      .notNull()
      .references(() => chatMessagesTable.id, {
        onDelete: 'cascade',
        onUpdate: 'restrict',
      }),
    userId: int('userId')
      .notNull()
      .references(() => usersTable.id, {
        onDelete: 'cascade',
        onUpdate: 'restrict',
      }),
  },
  (table) => [
    primaryKey({ columns: [table.messageId, table.userId] }),
    index('chatMentions_userId_messageId_idx').on(
      table.userId,
      table.messageId,
    ),
  ],
)

export default chatMentionsTable

export type ChatMentionsTable = typeof chatMentionsTable.$inferSelect // return type when queried
export type ChatMentionsTableNew = typeof chatMentionsTable.$inferInsert // insert type

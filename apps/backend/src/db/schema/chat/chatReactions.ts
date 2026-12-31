import { mysqlTable, int, primaryKey, customType } from 'drizzle-orm/mysql-core'
import { CHAT_EMOJI_MAX_BYTES } from '@repo/shared/src/api/general/chat/chat.schema'
import usersTable from '../users'
import chatMessagesTable from './chatMessages'

// The binary collation keeps emojis that differ only in a variation selector or a skin tone apart, which the default
// collation would treat as equal.
const emojiColumn = customType<{ data: string }>({
  dataType: () => `varchar(${CHAT_EMOJI_MAX_BYTES}) COLLATE utf8mb4_bin`,
})

const chatReactionsTable = mysqlTable(
  'chatReactions',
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
    emoji: emojiColumn('emoji').notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.messageId, table.userId, table.emoji] }),
  ],
)

export default chatReactionsTable

export type ChatReactionsTable = typeof chatReactionsTable.$inferSelect // return type when queried
export type ChatReactionsTableNew = typeof chatReactionsTable.$inferInsert // insert type

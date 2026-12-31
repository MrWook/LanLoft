import {
  mysqlTable,
  int,
  varchar,
  datetime,
  index,
} from 'drizzle-orm/mysql-core'
import { CHAT_BODY_MAX_LENGTH } from '@repo/shared/src/api/general/chat/chat.schema'
import usersTable from '../users'
import chatConversationsTable from './chatConversations'

const chatMessagesTable = mysqlTable(
  'chatMessages',
  {
    id: int('id').autoincrement().primaryKey(),
    conversationId: int('conversationId')
      .notNull()
      .references(() => chatConversationsTable.id, {
        onDelete: 'cascade',
        onUpdate: 'restrict',
      }),
    authorId: int('authorId')
      .notNull()
      .references(() => usersTable.id, {
        onDelete: 'cascade',
        onUpdate: 'restrict',
      }),
    body: varchar('body', { length: CHAT_BODY_MAX_LENGTH }).notNull(),
    createdAt: datetime('createdAt', { mode: 'date' }).notNull(),
    editedAt: datetime('editedAt', { mode: 'date' }),
    // a deleted message stays as a placeholder, so replies still find it
    deletedAt: datetime('deletedAt', { mode: 'date' }),
    // no foreign key, as a reply to a message of the same table is no reason to block its removal
    replyToMessageId: int('replyToMessageId'),
  },
  (table) => [
    index('chatMessages_conversationId_id_idx').on(
      table.conversationId,
      table.id,
    ),
  ],
)

export default chatMessagesTable

export type ChatMessagesTable = typeof chatMessagesTable.$inferSelect // return type when queried
export type ChatMessagesTableNew = typeof chatMessagesTable.$inferInsert // insert type

import type { MySql2Database } from 'drizzle-orm/mysql2'
import { desc, eq, isNull, and, sql } from 'drizzle-orm'
import { alias } from 'drizzle-orm/mysql-core'
import {
  CHAT_PIN_LIMIT,
  type ChatPin,
} from '@repo/shared/src/api/general/chat/chat.schema'
import chatConversationsTable from '../../schema/chat/chatConversations'
import chatMessagesTable from '../../schema/chat/chatMessages'
import chatPinsTable from '../../schema/chat/chatPins'
import usersTable from '../../schema/users'
import { lockUsersForShare } from '../../lockUsersForShare'

export type ChatPinResult =
  'pinned' | 'already' | 'limit' | 'deleted' | 'notFound'

class ChatPinsRepository {
  constructor(protected db: MySql2Database) {}

  async pin(
    conversationId: number,
    messageId: number,
    userId: number,
  ): Promise<ChatPinResult> {
    return await this.db.transaction(async (transaction) => {
      // The pinner's row is locked before the conversation, in the order of a user's removal (see
      // `lockUsersForShare`), which deletes their direct messages; a pinner removed meanwhile pins no more.
      const existingUserIds = await lockUsersForShare(transaction, [userId])
      if (!existingUserIds.has(userId)) {
        return 'notFound'
      }
      // The lock makes two pins of one conversation run one after the other, so both can't see room for the last one.
      await transaction
        .select({ id: chatConversationsTable.id })
        .from(chatConversationsTable)
        .where(eq(chatConversationsTable.id, conversationId))
        .for('update')
        .execute()
      // A delete between the route's check and this lock would leave a pin with an empty body. The lock on the message
      // makes a delete that is on its way wait until the pin is in.
      const rows = await transaction
        .select({ deletedAt: chatMessagesTable.deletedAt })
        .from(chatMessagesTable)
        .where(eq(chatMessagesTable.id, messageId))
        .for('update')
        .execute()
      const stored = rows.at(0)
      if (!stored || stored.deletedAt) {
        return 'deleted'
      }
      const pins = await transaction
        .select({ messageId: chatPinsTable.messageId })
        .from(chatPinsTable)
        .where(eq(chatPinsTable.conversationId, conversationId))
        .execute()
      if (pins.some((pin) => pin.messageId === messageId)) {
        return 'already'
      }
      if (pins.length >= CHAT_PIN_LIMIT) {
        return 'limit'
      }
      await transaction
        .insert(chatPinsTable)
        .values({
          conversationId,
          messageId,
          pinnedBy: userId,
          pinnedAt: new Date(),
        })
        .execute()
      return 'pinned'
    })
  }

  async unpin(messageId: number): Promise<boolean> {
    const [result] = await this.db
      .delete(chatPinsTable)
      .where(eq(chatPinsTable.messageId, messageId))
      .execute()
    return result.affectedRows > 0
  }

  // Newest pin first.
  async findForConversation(conversationId: number): Promise<ChatPin[]> {
    const author = alias(usersTable, 'author')
    const pinner = alias(usersTable, 'pinner')
    const rows = await this.db
      .select({
        messageId: chatPinsTable.messageId,
        body: chatMessagesTable.body,
        authorId: chatMessagesTable.authorId,
        authorName: sql<string>`coalesce(${author.nickname}, ${author.username})`,
        pinnedAt: chatPinsTable.pinnedAt,
        pinnedByName: sql<
          string | null
        >`coalesce(${pinner.nickname}, ${pinner.username})`,
      })
      .from(chatPinsTable)
      .innerJoin(
        chatMessagesTable,
        eq(chatMessagesTable.id, chatPinsTable.messageId),
      )
      .innerJoin(author, eq(author.id, chatMessagesTable.authorId))
      .leftJoin(pinner, eq(pinner.id, chatPinsTable.pinnedBy))
      .where(
        and(
          eq(chatPinsTable.conversationId, conversationId),
          isNull(chatMessagesTable.deletedAt),
        ),
      )
      .orderBy(desc(chatPinsTable.pinnedAt), desc(chatPinsTable.id))
      .execute()
    return rows.map((row) => ({
      ...row,
      pinnedAt: row.pinnedAt.toISOString(),
    }))
  }
}

export default ChatPinsRepository

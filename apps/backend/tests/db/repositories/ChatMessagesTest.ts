import { eq } from 'drizzle-orm'
import ChatMessagesRepository from '../../../src/db/repository/chat/ChatMessages'
import chatMessagesTable, {
  ChatMessagesTableNew,
} from '../../../src/db/schema/chat/chatMessages'
import chatMentionsTable from '../../../src/db/schema/chat/chatMentions'
import chatReactionsTable from '../../../src/db/schema/chat/chatReactions'

class ChatMessagesTestRepository extends ChatMessagesRepository {
  async seedEntry(
    overwriteEntry: Pick<ChatMessagesTableNew, 'conversationId' | 'authorId'> &
      Partial<ChatMessagesTableNew>,
  ) {
    const values = {
      body: 'someMessage',
      createdAt: new Date('2025-10-10T10:00:00.000Z'),
      ...overwriteEntry,
    }
    const result = await this.db
      .insert(chatMessagesTable)
      .values(values)
      .execute()

    return { ...values, id: result[0].insertId }
  }

  async seedReaction(messageId: number, userId: number, emoji: string) {
    await this.db
      .insert(chatReactionsTable)
      .values({ messageId, userId, emoji })
      .execute()
  }

  async seedMention(messageId: number, userId: number) {
    await this.db
      .insert(chatMentionsTable)
      .values({ messageId, userId })
      .execute()
  }

  async findMentions(messageId: number) {
    return await this.db
      .select()
      .from(chatMentionsTable)
      .where(eq(chatMentionsTable.messageId, messageId))
      .execute()
  }

  async findReactionRows(messageId: number) {
    return await this.db
      .select()
      .from(chatReactionsTable)
      .where(eq(chatReactionsTable.messageId, messageId))
      .execute()
  }
}

export default ChatMessagesTestRepository

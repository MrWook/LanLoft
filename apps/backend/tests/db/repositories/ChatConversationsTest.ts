import { asc, eq, inArray } from 'drizzle-orm'
import { ChatConversationKind } from '@repo/shared/src/api/general/chat/chat.schema'
import ChatConversationsRepository from '../../../src/db/repository/chat/ChatConversations'
import chatConversationsTable, {
  ChatConversationsTableNew,
} from '../../../src/db/schema/chat/chatConversations'
import chatGroupLeavesTable from '../../../src/db/schema/chat/chatGroupLeaves'
import chatMembersTable, {
  ChatMembersTableNew,
} from '../../../src/db/schema/chat/chatMembers'

class ChatConversationsTestRepository extends ChatConversationsRepository {
  async seedEntry(overwriteEntry?: Partial<ChatConversationsTableNew>) {
    const values = {
      kind: ChatConversationKind.GROUP,
      name: 'someGroup',
      createdAt: new Date('2025-10-10T10:00:00.000Z'),
      ...overwriteEntry,
    }
    const result = await this.db
      .insert(chatConversationsTable)
      .values(values)
      .execute()

    return { ...values, id: result[0].insertId }
  }

  // The key is "<low>:<high>" whatever the order of the arguments, as the repository builds it. The first user opened
  // it, so they list it while it is empty.
  async seedDirect(userId: number, partnerId: number) {
    const [low, high] = [userId, partnerId].sort((a, b) => a - b)
    const conversation = await this.seedEntry({
      kind: ChatConversationKind.DIRECT,
      name: null,
      directKey: `${low}:${high}`,
    })
    await this.seedMember(conversation.id, userId, {
      openedAt: new Date('2025-10-10T10:00:00.000Z'),
    })
    await this.seedMember(conversation.id, partnerId)
    return conversation
  }

  async seedMember(
    conversationId: number,
    userId: number,
    overwriteEntry?: Partial<ChatMembersTableNew>,
  ) {
    const values = {
      conversationId,
      userId,
      joinedAt: new Date('2025-10-10T10:00:00.000Z'),
      ...overwriteEntry,
    }
    await this.db.insert(chatMembersTable).values(values).execute()
    return values
  }

  async findEntry(id: number) {
    const rows = await this.db
      .select()
      .from(chatConversationsTable)
      .where(eq(chatConversationsTable.id, id))
      .execute()
    return rows.at(0) ?? null
  }

  async findMembers(conversationId: number) {
    return await this.db
      .select()
      .from(chatMembersTable)
      .where(eq(chatMembersTable.conversationId, conversationId))
      .orderBy(asc(chatMembersTable.userId))
      .execute()
  }

  async findLeaverIds(conversationId: number) {
    const rows = await this.db
      .select({ userId: chatGroupLeavesTable.userId })
      .from(chatGroupLeavesTable)
      .where(eq(chatGroupLeavesTable.conversationId, conversationId))
      .execute()
    return rows.map((row) => row.userId)
  }

  async findByDirectKeyForTest(directKey: string) {
    return await this.db
      .select()
      .from(chatConversationsTable)
      .where(eq(chatConversationsTable.directKey, directKey))
      .execute()
  }

  // The chat specs share their tables with each other, so a spec removes only the conversations it made.
  async deleteEntries(ids: readonly number[]) {
    if (!ids.length) {
      return
    }
    await this.db
      .delete(chatConversationsTable)
      .where(inArray(chatConversationsTable.id, [...ids]))
      .execute()
  }
}

export default ChatConversationsTestRepository

import type { MySql2Database } from 'drizzle-orm/mysql2'
import { and, asc, desc, eq, gt, gte, inArray, lt, sql } from 'drizzle-orm'
import {
  CHAT_REACTION_EMOJI_LIMIT,
  ChatConversationKind,
  type ChatMessage,
  type ChatReaction,
} from '@repo/shared/src/api/general/chat/chat.schema'
import chatConversationsTable from '../../schema/chat/chatConversations'
import chatMessagesTable, {
  type ChatMessagesTable,
} from '../../schema/chat/chatMessages'
import chatMentionsTable from '../../schema/chat/chatMentions'
import chatReactionsTable from '../../schema/chat/chatReactions'
import usersTable from '../../schema/users'
import chatMembersTable from '../../schema/chat/chatMembers'
import { lockUsersForShare } from '../../lockUsersForShare'
import { moveReadMarker } from './ChatConversations'

export interface ChatPageQuery {
  before?: number
  after?: number
  around?: number
  limit: number
}

export interface NewChatMessage {
  conversationId: number
  authorId: number
  body: string
  replyToMessageId: number | null
  mentionedUserIds: readonly number[]
}

export type ChatMessageCreateResult =
  { status: 'created'; id: number } | { status: 'notFound' }

export type ChatReactionResult = 'added' | 'limit' | 'notFound'

// The nickname is optional, the username stands in for it as everywhere else.
const nicknameOf = sql<string>`coalesce(${usersTable.nickname}, ${usersTable.username})`

class ChatMessagesRepository {
  constructor(protected db: MySql2Database) {}

  // The viewer is not needed for the rows themselves: a blocked author's message is collapsed by the client, which
  // needs its text for "show".
  async findPage(
    conversationId: number,
    query: ChatPageQuery,
    _viewerId: number,
  ): Promise<ChatMessage[]> {
    if (query.around !== undefined) {
      return await this.findAround(conversationId, query.around, query.limit)
    }
    const isCatchUp = query.after !== undefined && query.before === undefined
    const rows = await this.db
      .select()
      .from(chatMessagesTable)
      .where(
        and(
          eq(chatMessagesTable.conversationId, conversationId),
          query.before === undefined
            ? undefined
            : lt(chatMessagesTable.id, query.before),
          query.after === undefined
            ? undefined
            : gt(chatMessagesTable.id, query.after),
        ),
      )
      .orderBy(
        isCatchUp ? asc(chatMessagesTable.id) : desc(chatMessagesTable.id),
      )
      .limit(query.limit)
      .execute()
    const oldestFirst = isCatchUp ? rows : rows.toReversed()
    return await this.toChatMessages(oldestFirst)
  }

  // A pin or a search hit opens at its place: half of the page lies before the message, the rest starts with it. A
  // deleted message is still a row, so it keeps its place too.
  private async findAround(
    conversationId: number,
    around: number,
    limit: number,
  ): Promise<ChatMessage[]> {
    const beforeCount = Math.floor(limit / 2)
    let older: ChatMessagesTable[] = []
    if (beforeCount > 0) {
      older = await this.db
        .select()
        .from(chatMessagesTable)
        .where(
          and(
            eq(chatMessagesTable.conversationId, conversationId),
            lt(chatMessagesTable.id, around),
          ),
        )
        .orderBy(desc(chatMessagesTable.id))
        .limit(beforeCount)
        .execute()
    }
    const newer = await this.db
      .select()
      .from(chatMessagesTable)
      .where(
        and(
          eq(chatMessagesTable.conversationId, conversationId),
          gte(chatMessagesTable.id, around),
        ),
      )
      .orderBy(asc(chatMessagesTable.id))
      .limit(limit - beforeCount)
      .execute()
    return await this.toChatMessages([...older.toReversed(), ...newer])
  }

  async findById(id: number): Promise<ChatMessagesTable | null> {
    const rows = await this.db
      .select()
      .from(chatMessagesTable)
      .where(eq(chatMessagesTable.id, id))
      .execute()
    return rows.at(0) ?? null
  }

  async toChatMessage(id: number): Promise<ChatMessage | null> {
    const row = await this.findById(id)
    if (!row) {
      return null
    }
    return (await this.toChatMessages([row])).at(0) ?? null
  }

  private async toChatMessages(
    rows: readonly ChatMessagesTable[],
  ): Promise<ChatMessage[]> {
    if (!rows.length) {
      return []
    }
    const ids = rows.map((row) => row.id)
    const replyIds = rows.flatMap((row) =>
      row.replyToMessageId === null ? [] : [row.replyToMessageId],
    )
    const originals = await (replyIds.length
      ? this.db
          .select()
          .from(chatMessagesTable)
          .where(inArray(chatMessagesTable.id, replyIds))
          .execute()
      : [])
    const originalById = new Map(originals.map((row) => [row.id, row]))

    const authorIds = [
      ...new Set([...rows, ...originals].map((row) => row.authorId)),
    ]
    const authors = await this.db
      .select({ id: usersTable.id, nickname: nicknameOf })
      .from(usersTable)
      .where(inArray(usersTable.id, authorIds))
      .execute()
    const nicknameById = new Map(authors.map((row) => [row.id, row.nickname]))

    const reactionRows = await this.db
      .select({
        messageId: chatReactionsTable.messageId,
        userId: chatReactionsTable.userId,
        emoji: chatReactionsTable.emoji,
      })
      .from(chatReactionsTable)
      .where(inArray(chatReactionsTable.messageId, ids))
      .orderBy(asc(chatReactionsTable.emoji), asc(chatReactionsTable.userId))
      .execute()
    const reactionsByMessage = new Map<number, ChatReaction[]>()
    for (const row of reactionRows) {
      const reactions = reactionsByMessage.get(row.messageId) ?? []
      const reaction = reactions.find((entry) => entry.emoji === row.emoji)
      if (reaction) {
        reaction.userIds.push(row.userId)
      } else {
        reactions.push({ emoji: row.emoji, userIds: [row.userId] })
      }
      reactionsByMessage.set(row.messageId, reactions)
    }

    const mentionRows = await this.db
      .select()
      .from(chatMentionsTable)
      .where(inArray(chatMentionsTable.messageId, ids))
      .orderBy(asc(chatMentionsTable.userId))
      .execute()
    const mentionsByMessage = new Map<number, number[]>()
    for (const row of mentionRows) {
      const userIds = mentionsByMessage.get(row.messageId) ?? []
      userIds.push(row.userId)
      mentionsByMessage.set(row.messageId, userIds)
    }

    return rows.map((row) => {
      const original =
        row.replyToMessageId === null
          ? undefined
          : originalById.get(row.replyToMessageId)
      return {
        id: row.id,
        conversationId: row.conversationId,
        authorId: row.authorId,
        authorNickname: nicknameById.get(row.authorId) ?? '',
        body: row.body,
        createdAt: row.createdAt.toISOString(),
        editedAt: row.editedAt?.toISOString() ?? null,
        deletedAt: row.deletedAt?.toISOString() ?? null,
        replyTo: original
          ? {
              messageId: original.id,
              authorId: original.authorId,
              authorNickname: nicknameById.get(original.authorId) ?? '',
              firstLine:
                original.deletedAt === null
                  ? (original.body.split('\n').at(0) ?? '')
                  : null,
            }
          : null,
        reactions: reactionsByMessage.get(row.id) ?? [],
        mentionedUserIds: mentionsByMessage.get(row.id) ?? [],
      }
    })
  }

  async create(message: NewChatMessage): Promise<ChatMessageCreateResult> {
    return await this.db.transaction(async (transaction) => {
      // The author and the mentioned users are locked before the conversation, in the removal's order (see
      // `lockUsersForShare`): a removed author answers notFound and a removed mentioned user is left out.
      const existingUserIds = await lockUsersForShare(transaction, [
        message.authorId,
        ...message.mentionedUserIds,
      ])
      if (!existingUserIds.has(message.authorId)) {
        return { status: 'notFound' }
      }
      // The insert's foreign key check takes a shared lock on the conversation, which two senders would then both
      // hold while each waits to update it. Taking the exclusive lock first makes the sends run one after the other.
      const conversation = (
        await transaction
          .select({
            id: chatConversationsTable.id,
            kind: chatConversationsTable.kind,
          })
          .from(chatConversationsTable)
          .where(eq(chatConversationsTable.id, message.conversationId))
          .for('update')
          .execute()
      ).at(0)
      if (!conversation) {
        return { status: 'notFound' }
      }
      // The route checked the membership before, but the owner's edit, a feature group's sync or a leave may have
      // removed the author since. Each of them takes this lock, so the row read now is the current one, and a removed
      // member's message is refused instead of slipping in.
      if (conversation.kind !== ChatConversationKind.ROOM) {
        const membership = (
          await transaction
            .select({ userId: chatMembersTable.userId })
            .from(chatMembersTable)
            .where(
              and(
                eq(chatMembersTable.conversationId, conversation.id),
                eq(chatMembersTable.userId, message.authorId),
              ),
            )
            .for('update')
            .execute()
        ).at(0)
        if (!membership) {
          return { status: 'notFound' }
        }
      }
      const [{ insertId }] = await transaction
        .insert(chatMessagesTable)
        .values({
          conversationId: message.conversationId,
          authorId: message.authorId,
          body: message.body,
          replyToMessageId: message.replyToMessageId,
          createdAt: new Date(),
        })
        .execute()
      // A mentioned user removed since the route read the attendees is left out, as their row is gone
      const mentionedUserIds = [...new Set(message.mentionedUserIds)].filter(
        (userId) => existingUserIds.has(userId),
      )
      if (mentionedUserIds.length) {
        await transaction
          .insert(chatMentionsTable)
          .values(
            mentionedUserIds.map((userId) => ({ messageId: insertId, userId })),
          )
          .execute()
      }
      await transaction
        .update(chatConversationsTable)
        .set({
          lastMessageId: sql`greatest(coalesce(${chatConversationsTable.lastMessageId}, 0), ${insertId})`,
        })
        .where(eq(chatConversationsTable.id, message.conversationId))
        .execute()
      // One's own message is never unread.
      await moveReadMarker(
        transaction,
        conversation,
        message.authorId,
        insertId,
      )
      return { status: 'created', id: insertId }
    })
  }

  // The mentions stay as they were sent: an edit pings nobody new.
  async edit(id: number, body: string): Promise<void> {
    await this.db
      .update(chatMessagesTable)
      .set({ body, editedAt: new Date() })
      .where(eq(chatMessagesTable.id, id))
      .execute()
  }

  // The row stays as a placeholder, so replies and the order of the conversation keep their place.
  async softDelete(id: number): Promise<void> {
    await this.db.transaction(async (transaction) => {
      await transaction
        .update(chatMessagesTable)
        .set({ body: '', deletedAt: new Date() })
        .where(eq(chatMessagesTable.id, id))
        .execute()
      await transaction
        .delete(chatReactionsTable)
        .where(eq(chatReactionsTable.messageId, id))
        .execute()
      await transaction
        .delete(chatMentionsTable)
        .where(eq(chatMentionsTable.messageId, id))
        .execute()
    })
  }

  async addReaction(
    messageId: number,
    userId: number,
    emoji: string,
  ): Promise<ChatReactionResult> {
    return await this.db.transaction(async (transaction) => {
      // The reactor's row is locked before the message, in the order of a user's removal (see `lockUsersForShare`),
      // which deletes their direct messages and their own messages; a reactor removed meanwhile reacts no more.
      const existingUserIds = await lockUsersForShare(transaction, [userId])
      if (!existingUserIds.has(userId)) {
        return 'notFound'
      }
      // The lock makes two reactions on one message run one after the other, so both can't see room for the last one.
      const lockedMessage = (
        await transaction
          .select({ id: chatMessagesTable.id })
          .from(chatMessagesTable)
          .where(eq(chatMessagesTable.id, messageId))
          .for('update')
          .execute()
      ).at(0)
      if (!lockedMessage) {
        return 'notFound'
      }
      const emojis = await transaction
        .selectDistinct({ emoji: chatReactionsTable.emoji })
        .from(chatReactionsTable)
        .where(eq(chatReactionsTable.messageId, messageId))
        .execute()
      const isKnown = emojis.some((row) => row.emoji === emoji)
      if (!isKnown && emojis.length >= CHAT_REACTION_EMOJI_LIMIT) {
        return 'limit'
      }
      await transaction
        .insert(chatReactionsTable)
        .ignore()
        .values({ messageId, userId, emoji })
        .execute()
      return 'added'
    })
  }

  async removeReaction(
    messageId: number,
    userId: number,
    emoji: string,
  ): Promise<void> {
    await this.db
      .delete(chatReactionsTable)
      .where(
        and(
          eq(chatReactionsTable.messageId, messageId),
          eq(chatReactionsTable.userId, userId),
          eq(chatReactionsTable.emoji, emoji),
        ),
      )
      .execute()
  }

  async findReactions(messageId: number): Promise<ChatReaction[]> {
    return (await this.toChatMessage(messageId))?.reactions ?? []
  }
}

export default ChatMessagesRepository

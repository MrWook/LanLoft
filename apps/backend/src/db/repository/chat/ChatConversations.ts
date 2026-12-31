import type { MySql2Database } from 'drizzle-orm/mysql2'
import {
  and,
  asc,
  count,
  desc,
  eq,
  gt,
  inArray,
  isNotNull,
  isNull,
  lte,
  max,
  ne,
  notInArray,
  or,
  sql,
} from 'drizzle-orm'
import {
  CHAT_UNREAD_CAP,
  type ChatConversation,
  ChatConversationKind,
} from '@repo/shared/src/api/general/chat/chat.schema'
import isDuplicateEntry from '../../isDuplicateEntry'
import isMissingReference from '../../isMissingReference'
import { lockUsersForShare } from '../../lockUsersForShare'
import chatConversationsTable, {
  type ChatConversationsTable,
} from '../../schema/chat/chatConversations'
import chatGroupLeavesTable from '../../schema/chat/chatGroupLeaves'
import chatMembersTable from '../../schema/chat/chatMembers'
import chatMessagesTable from '../../schema/chat/chatMessages'
import chatMentionsTable from '../../schema/chat/chatMentions'
import chatBlocksTable from '../../schema/chat/chatBlocks'
import settingsTable from '../../schema/independent/settings'

const ANNOUNCEMENTS_CHAT_ROOM_SETTING = 'announcementsChatRoomId'
const MEMBER_CONVERSATION_FOREIGN_KEY =
  'chatMembers_conversationId_chatConversations_id_fkey'
const MEMBER_USER_FOREIGN_KEY = 'chatMembers_userId_users_id_fkey'

// A member a chat write names was removed after the route checked it. The write locks the users' rows before it
// inserts their member rows (see `lockUsersForShare`), so it waits for a removal in progress and then finds the user
// gone; the route answers as for a user it never found.
export class ChatMemberGone extends Error {}

// Locks the users a chat write adds, in the order of a user's removal, and refuses the write when one is gone.
const lockChatMembers = async (
  transaction: Parameters<typeof lockUsersForShare>[0],
  userIds: readonly number[],
): Promise<void> => {
  const existingIds = await lockUsersForShare(transaction, userIds)
  if (!userIds.every((userId) => existingIds.has(userId))) {
    throw new ChatMemberGone()
  }
}

export type ChatLeaveResult =
  | { outcome: 'left'; ownerId: number | null }
  | { outcome: 'deleted' }
  | { outcome: 'leaverRemoved' }

export interface ChatGroupChange {
  name?: string
  memberIds?: readonly number[]
}

export type Executor = Pick<
  MySql2Database,
  'select' | 'insert' | 'update' | 'delete'
>

class ChatConversationsRepository {
  constructor(protected db: MySql2Database) {}

  async findForUser(userId: number): Promise<ChatConversation[]> {
    const rooms = await this.db
      .select()
      .from(chatConversationsTable)
      .where(eq(chatConversationsTable.kind, ChatConversationKind.ROOM))
      .orderBy(
        asc(chatConversationsTable.position),
        asc(chatConversationsTable.id),
      )
      .execute()

    const memberRows = await this.db
      .select({
        conversation: chatConversationsTable,
        lastReadMessageId: chatMembersTable.lastReadMessageId,
      })
      .from(chatMembersTable)
      .innerJoin(
        chatConversationsTable,
        eq(chatConversationsTable.id, chatMembersTable.conversationId),
      )
      .where(
        and(
          eq(chatMembersTable.userId, userId),
          inArray(chatConversationsTable.kind, [
            ChatConversationKind.GROUP,
            ChatConversationKind.DIRECT,
          ]),
          // Both users are members from the open, but the partner learns of a direct message with its first chat
          // message, so until then only whoever opened it lists it.
          or(
            ne(chatConversationsTable.kind, ChatConversationKind.DIRECT),
            isNotNull(chatConversationsTable.lastMessageId),
            isNotNull(chatMembersTable.openedAt),
          ),
        ),
      )
      .orderBy(
        desc(sql`coalesce(${chatConversationsTable.lastMessageId}, 0)`),
        desc(chatConversationsTable.id),
      )
      .execute()

    // A room has a marker row only once its reader marked something read.
    const roomMarkers = await this.db
      .select({
        conversationId: chatMembersTable.conversationId,
        lastReadMessageId: chatMembersTable.lastReadMessageId,
      })
      .from(chatMembersTable)
      .where(
        and(
          eq(chatMembersTable.userId, userId),
          inArray(
            chatMembersTable.conversationId,
            rooms.map((room) => room.id).concat(-1),
          ),
        ),
      )
      .execute()
    const roomMarkerById = new Map(
      roomMarkers.map((row) => [row.conversationId, row.lastReadMessageId]),
    )

    const entries = [
      ...rooms.map((conversation) => ({
        conversation,
        lastReadMessageId: roomMarkerById.get(conversation.id) ?? null,
      })),
      ...memberRows,
    ]

    const groupedIds = memberRows.map((row) => row.conversation.id)
    const memberships = await (groupedIds.length
      ? this.db
          .select({
            conversationId: chatMembersTable.conversationId,
            userId: chatMembersTable.userId,
          })
          .from(chatMembersTable)
          .where(inArray(chatMembersTable.conversationId, groupedIds))
          .orderBy(asc(chatMembersTable.joinedAt), asc(chatMembersTable.userId))
          .execute()
      : [])
    const memberIdsByConversation = new Map<number, number[]>()
    for (const row of memberships) {
      const ids = memberIdsByConversation.get(row.conversationId) ?? []
      ids.push(row.userId)
      memberIdsByConversation.set(row.conversationId, ids)
    }

    const counts = await this.countUnread(
      entries.map(({ conversation }) => conversation.id),
      userId,
    )

    return entries.map(({ conversation, lastReadMessageId }) => {
      const memberIds = memberIdsByConversation.get(conversation.id) ?? []
      const partnerId =
        conversation.kind === ChatConversationKind.DIRECT
          ? (memberIds.find((id) => id !== userId) ?? null)
          : null
      const { unreadCount, mentionCount } = counts.get(conversation.id) ?? {
        unreadCount: 0,
        mentionCount: 0,
      }
      return {
        id: conversation.id,
        kind: conversation.kind,
        name: conversation.name,
        partnerId,
        ownerId: conversation.ownerId,
        isFeatureOwned: conversation.ownerFeature !== null,
        isReadOnly: conversation.isReadOnly,
        ownerFeature: conversation.ownerFeature,
        memberIds,
        unreadCount,
        mentionCount,
        lastMessageId: conversation.lastMessageId,
        lastReadMessageId,
      }
    })
  }

  // One grouped query for all conversations of the list, as the sidebar and the badge reload it. The marker comes from
  // the same member row the list reads (a room without one counts from the start). Both counts stop one above the cap,
  // so the badge can show "10+": the messages are ranked per conversation and per mention, and only the first ranks
  // above the cap are counted. Ranking mentions apart keeps a mention behind more than the cap of other messages, and
  // the capped sum of both ranks is the capped total.
  private async countUnread(
    conversationIds: readonly number[],
    userId: number,
  ): Promise<Map<number, { unreadCount: number; mentionCount: number }>> {
    if (!conversationIds.length) {
      return new Map()
    }
    const isMention = sql<number>`${chatMentionsTable.messageId} is not null`
    const unread = this.db
      .select({
        conversationId: chatMessagesTable.conversationId,
        isMention: isMention.as('isMention'),
        rank: sql<number>`row_number() over (partition by ${chatMessagesTable.conversationId}, ${isMention} order by ${chatMessagesTable.id} desc)`.as(
          'unreadRank',
        ),
      })
      .from(chatMessagesTable)
      .leftJoin(
        chatMembersTable,
        and(
          eq(chatMembersTable.conversationId, chatMessagesTable.conversationId),
          eq(chatMembersTable.userId, userId),
        ),
      )
      .leftJoin(
        chatMentionsTable,
        and(
          eq(chatMentionsTable.messageId, chatMessagesTable.id),
          eq(chatMentionsTable.userId, userId),
        ),
      )
      .where(
        and(
          inArray(chatMessagesTable.conversationId, [...conversationIds]),
          gt(
            chatMessagesTable.id,
            sql`coalesce(${chatMembersTable.lastReadMessageId}, 0)`,
          ),
          ne(chatMessagesTable.authorId, userId),
          isNull(chatMessagesTable.deletedAt),
          notInArray(
            chatMessagesTable.authorId,
            this.db
              .select({ id: chatBlocksTable.blockedId })
              .from(chatBlocksTable)
              .where(eq(chatBlocksTable.blockerId, userId)),
          ),
        ),
      )
      .as('unread')
    const rows = await this.db
      .select({
        conversationId: unread.conversationId,
        unreadCount: count(),
        mentionCount: count(sql`case when ${unread.isMention} then 1 end`),
      })
      .from(unread)
      .where(lte(unread.rank, CHAT_UNREAD_CAP + 1))
      .groupBy(unread.conversationId)
      .execute()
    return new Map(
      rows.map((row) => [
        row.conversationId,
        {
          unreadCount: Math.min(row.unreadCount, CHAT_UNREAD_CAP + 1),
          mentionCount: row.mentionCount,
        },
      ]),
    )
  }

  async findReadable(
    conversationId: number,
    userId: number,
  ): Promise<ChatConversationsTable | null> {
    const conversation = (
      await this.db
        .select()
        .from(chatConversationsTable)
        .where(eq(chatConversationsTable.id, conversationId))
        .execute()
    ).at(0)
    if (!conversation) {
      return null
    }
    if (conversation.kind === ChatConversationKind.ROOM) {
      return conversation
    }
    const member = (
      await this.db
        .select({ userId: chatMembersTable.userId })
        .from(chatMembersTable)
        .where(
          and(
            eq(chatMembersTable.conversationId, conversationId),
            eq(chatMembersTable.userId, userId),
          ),
        )
        .execute()
    ).at(0)
    return member ? conversation : null
  }

  async findMemberIds(conversationId: number): Promise<number[]> {
    const rows = await this.db
      .select({ userId: chatMembersTable.userId })
      .from(chatMembersTable)
      .where(eq(chatMembersTable.conversationId, conversationId))
      .orderBy(asc(chatMembersTable.joinedAt), asc(chatMembersTable.userId))
      .execute()
    return rows.map((row) => row.userId)
  }

  // The groups and direct messages a user belongs to, each with all of its members. Unlike findForUser it reads every
  // membership, so it also holds an empty direct message the user never opened, which the removal of the user still
  // has to announce to whoever opened it.
  async findMembershipsOfUser(
    userId: number,
  ): Promise<{ conversationId: number; memberIds: number[] }[]> {
    const ownRows = await this.db
      .select({ conversationId: chatMembersTable.conversationId })
      .from(chatMembersTable)
      .innerJoin(
        chatConversationsTable,
        eq(chatConversationsTable.id, chatMembersTable.conversationId),
      )
      .where(
        and(
          eq(chatMembersTable.userId, userId),
          ne(chatConversationsTable.kind, ChatConversationKind.ROOM),
        ),
      )
      .execute()
    const conversationIds = ownRows.map((row) => row.conversationId)
    if (!conversationIds.length) {
      return []
    }

    const rows = await this.db
      .select({
        conversationId: chatMembersTable.conversationId,
        userId: chatMembersTable.userId,
      })
      .from(chatMembersTable)
      .where(inArray(chatMembersTable.conversationId, conversationIds))
      .orderBy(asc(chatMembersTable.joinedAt), asc(chatMembersTable.userId))
      .execute()
    return conversationIds.map((conversationId) => ({
      conversationId,
      memberIds: rows
        .filter((row) => row.conversationId === conversationId)
        .map((row) => row.userId),
    }))
  }

  async findOrCreateDirect(
    userId: number,
    partnerId: number,
  ): Promise<ChatConversationsTable> {
    const directKey = `${Math.min(userId, partnerId)}:${Math.max(userId, partnerId)}`
    const existing = await this.findByDirectKey(directKey)
    if (existing) {
      await this.markDirectOpened(existing, userId)
      return existing
    }
    try {
      await this.db.transaction(async (transaction) => {
        await lockChatMembers(transaction, [userId, partnerId])
        const now = new Date()
        const [{ insertId }] = await transaction
          .insert(chatConversationsTable)
          .values({
            kind: ChatConversationKind.DIRECT,
            directKey,
            createdAt: now,
          })
          .execute()
        await transaction
          .insert(chatMembersTable)
          .values(
            [userId, partnerId].map((id) => ({
              conversationId: insertId,
              userId: id,
              joinedAt: now,
              openedAt: id === userId ? now : null,
            })),
          )
          .execute()
      })
    } catch (error) {
      // A concurrent request created the pair first, so its row is the one to answer.
      if (!isDuplicateEntry(error, 'directKey_unique')) {
        throw error
      }
    }
    const created = await this.findByDirectKey(directKey)
    if (!created) {
      throw new Error(
        `The direct message ${directKey} vanished after its create`,
      )
    }
    // A concurrent create by the partner made the pair without this user's open.
    await this.markDirectOpened(created, userId)
    return created
  }

  // Lists a direct message that is still empty to this user too, as they opened it.
  private async markDirectOpened(
    conversation: ChatConversationsTable,
    userId: number,
  ): Promise<void> {
    if (conversation.lastMessageId !== null) {
      return
    }
    await this.db
      .update(chatMembersTable)
      .set({ openedAt: new Date() })
      .where(
        and(
          eq(chatMembersTable.conversationId, conversation.id),
          eq(chatMembersTable.userId, userId),
          isNull(chatMembersTable.openedAt),
        ),
      )
      .execute()
  }

  private async findByDirectKey(
    directKey: string,
  ): Promise<ChatConversationsTable | null> {
    const rows = await this.db
      .select()
      .from(chatConversationsTable)
      .where(eq(chatConversationsTable.directKey, directKey))
      .execute()
    return rows.at(0) ?? null
  }

  async createGroup(
    ownerId: number,
    name: string,
    memberIds: readonly number[],
  ): Promise<number> {
    // The owner joins first, so a hand-over on a tie of the seconds still finds the oldest member.
    const ids = [ownerId, ...memberIds.filter((id) => id !== ownerId)]
    return await this.db.transaction(async (transaction) => {
      await lockChatMembers(transaction, ids)
      const now = new Date()
      const [{ insertId }] = await transaction
        .insert(chatConversationsTable)
        .values({
          kind: ChatConversationKind.GROUP,
          name,
          ownerId,
          createdAt: now,
        })
        .execute()
      await transaction
        .insert(chatMembersTable)
        .values(
          [...new Set(ids)].map((id) => ({
            conversationId: insertId,
            userId: id,
            joinedAt: now,
          })),
        )
        .execute()
      return insertId
    })
  }

  async editGroup(id: number, change: ChatGroupChange): Promise<void> {
    await this.db.transaction(async (transaction) => {
      // The users are locked before the conversation, as a user's removal locks them in that order. A wanted member
      // who is gone is refused, also one who was a member already, since the removal deleted their row.
      if (change.memberIds !== undefined) {
        await lockChatMembers(transaction, change.memberIds)
      }
      const conversation = (
        await transaction
          .select({ ownerId: chatConversationsTable.ownerId })
          .from(chatConversationsTable)
          .where(eq(chatConversationsTable.id, id))
          .for('update')
          .execute()
      ).at(0)
      if (!conversation) {
        return
      }
      if (change.name !== undefined) {
        await transaction
          .update(chatConversationsTable)
          .set({ name: change.name })
          .where(eq(chatConversationsTable.id, id))
          .execute()
      }
      if (change.memberIds === undefined) {
        return
      }
      const wanted = new Set(change.memberIds)
      if (conversation.ownerId !== null) {
        wanted.add(conversation.ownerId)
      }
      const current = await transaction
        .select({ userId: chatMembersTable.userId })
        .from(chatMembersTable)
        .where(eq(chatMembersTable.conversationId, id))
        .execute()
      const currentIds = new Set(current.map((row) => row.userId))
      const removed = [...currentIds].filter((userId) => !wanted.has(userId))
      if (removed.length) {
        await transaction
          .delete(chatMembersTable)
          .where(
            and(
              eq(chatMembersTable.conversationId, id),
              inArray(chatMembersTable.userId, removed),
            ),
          )
          .execute()
      }
      const added = [...wanted].filter((userId) => !currentIds.has(userId))
      if (added.length) {
        const now = new Date()
        await transaction
          .insert(chatMembersTable)
          .values(
            added.map((userId) => ({
              conversationId: id,
              userId,
              joinedAt: now,
            })),
          )
          .execute()
      }
    })
  }

  async leave(
    conversationId: number,
    userId: number,
  ): Promise<ChatLeaveResult> {
    return await this.db.transaction(async (transaction) => {
      // The leave record of a feature group names the leaver, so the leaver's row is locked before the conversation,
      // in the order of a user's removal (see `lockUsersForShare`), whose cascade deletes the member row this leave
      // deletes; a leaver removed meanwhile has left with the removal.
      const existingUserIds = await lockUsersForShare(transaction, [userId])
      if (!existingUserIds.has(userId)) {
        return { outcome: 'leaverRemoved' }
      }
      const conversation = (
        await transaction
          .select({
            ownerId: chatConversationsTable.ownerId,
            ownerFeature: chatConversationsTable.ownerFeature,
          })
          .from(chatConversationsTable)
          .where(eq(chatConversationsTable.id, conversationId))
          .for('update')
          .execute()
      ).at(0)
      if (!conversation) {
        return { outcome: 'deleted' }
      }
      await transaction
        .delete(chatMembersTable)
        .where(
          and(
            eq(chatMembersTable.conversationId, conversationId),
            eq(chatMembersTable.userId, userId),
          ),
        )
        .execute()
      if (conversation.ownerFeature !== null) {
        // The group of a team or a search has no owner and stays when it empties, and the record keeps the sync from
        // adding the member again while they stay in the team or the search.
        await transaction
          .insert(chatGroupLeavesTable)
          .values({ conversationId, userId })
          .onDuplicateKeyUpdate({ set: { userId } })
          .execute()
        return { outcome: 'left', ownerId: null }
      }
      const successor = await this.findLongestMember(
        transaction,
        conversationId,
      )
      if (successor === null) {
        await transaction
          .delete(chatConversationsTable)
          .where(eq(chatConversationsTable.id, conversationId))
          .execute()
        return { outcome: 'deleted' }
      }
      if (conversation.ownerId !== null && conversation.ownerId !== userId) {
        return { outcome: 'left', ownerId: conversation.ownerId }
      }
      await transaction
        .update(chatConversationsTable)
        .set({ ownerId: successor })
        .where(eq(chatConversationsTable.id, conversationId))
        .execute()
      return { outcome: 'left', ownerId: successor }
    })
  }

  // The member who joined first; the user id breaks a tie, as joinedAt has a resolution of a second.
  private async findLongestMember(
    executor: Executor,
    conversationId: number,
  ): Promise<number | null> {
    const row = (
      await executor
        .select({ userId: chatMembersTable.userId })
        .from(chatMembersTable)
        .where(eq(chatMembersTable.conversationId, conversationId))
        .orderBy(asc(chatMembersTable.joinedAt), asc(chatMembersTable.userId))
        .limit(1)
        .execute()
    ).at(0)
    return row?.userId ?? null
  }

  // The caller checked that the user may read the conversation. A removal that lands after that check leaves the
  // removed member without a row, and moveReadMarker never brings one back in a chat group or a direct message. A
  // room deleted after the check fails the upsert of its row on the foreign key, which answers false, so the caller
  // can tell the reader it is gone instead of failing. The same holds for a reader whose account was removed after
  // the request's session was read: the upsert fails on the user's key, and that answers false as well.
  async markRead(
    conversation: ReadMarkerConversation,
    userId: number,
    messageId: number,
  ): Promise<boolean> {
    try {
      await moveReadMarker(this.db, conversation, userId, messageId)
    } catch (error) {
      if (
        isMissingReference(error, MEMBER_CONVERSATION_FOREIGN_KEY) ||
        isMissingReference(error, MEMBER_USER_FOREIGN_KEY)
      ) {
        return false
      }
      throw error
    }
    return true
  }

  async findRooms(): Promise<ChatConversationsTable[]> {
    return await this.db
      .select()
      .from(chatConversationsTable)
      .where(eq(chatConversationsTable.kind, ChatConversationKind.ROOM))
      .orderBy(
        asc(chatConversationsTable.position),
        asc(chatConversationsTable.id),
      )
      .execute()
  }

  async createRoom(name: string, isReadOnly: boolean): Promise<number> {
    return await this.db.transaction(async (transaction) => {
      const [{ last }] = await transaction
        .select({ last: max(chatConversationsTable.position) })
        .from(chatConversationsTable)
        .where(eq(chatConversationsTable.kind, ChatConversationKind.ROOM))
        .for('update')
        .execute()
      const [{ insertId }] = await transaction
        .insert(chatConversationsTable)
        .values({
          kind: ChatConversationKind.ROOM,
          name,
          isReadOnly,
          position: (last ?? -1) + 1,
          createdAt: new Date(),
        })
        .execute()
      return insertId
    })
  }

  // The announcements room must stay read-only, so a room that becomes writable stops being it, in the same
  // transaction as the change.
  async editRoom(
    id: number,
    change: { name: string; isReadOnly: boolean },
  ): Promise<{ isAnnouncementsRoomCleared: boolean }> {
    return await this.db.transaction(async (transaction) => {
      await transaction
        .update(chatConversationsTable)
        .set({ name: change.name, isReadOnly: change.isReadOnly })
        .where(
          and(
            eq(chatConversationsTable.id, id),
            eq(chatConversationsTable.kind, ChatConversationKind.ROOM),
          ),
        )
        .execute()
      if (change.isReadOnly) {
        return { isAnnouncementsRoomCleared: false }
      }
      const isAnnouncementsRoomCleared = await this.clearAnnouncementsRoom(
        transaction,
        id,
      )
      return { isAnnouncementsRoomCleared }
    })
  }

  // The setting row exists once the announcements feature is migrated, until then the update matches nothing. The
  // answer tells whether the setting held this room, so the caller can tell the settings page.
  private async clearAnnouncementsRoom(
    executor: Executor,
    id: number,
  ): Promise<boolean> {
    const [result] = await executor
      .update(settingsTable)
      .set({ value: '' })
      .where(
        and(
          eq(settingsTable.name, ANNOUNCEMENTS_CHAT_ROOM_SETTING),
          eq(settingsTable.value, String(id)),
        ),
      )
      .execute()
    return result.affectedRows > 0
  }

  async removeRoom(
    id: number,
  ): Promise<{ isRemoved: boolean; isAnnouncementsRoomCleared: boolean }> {
    return await this.db.transaction(async (transaction) => {
      const [result] = await transaction
        .delete(chatConversationsTable)
        .where(
          and(
            eq(chatConversationsTable.id, id),
            eq(chatConversationsTable.kind, ChatConversationKind.ROOM),
          ),
        )
        .execute()
      if (result.affectedRows === 0) {
        return { isRemoved: false, isAnnouncementsRoomCleared: false }
      }
      const isAnnouncementsRoomCleared = await this.clearAnnouncementsRoom(
        transaction,
        id,
      )
      return { isRemoved: true, isAnnouncementsRoomCleared }
    })
  }

  async reorderRooms(ids: readonly number[]): Promise<void> {
    await this.db.transaction(async (transaction) => {
      for (const [position, id] of ids.entries()) {
        await transaction
          .update(chatConversationsTable)
          .set({ position })
          .where(
            and(
              eq(chatConversationsTable.id, id),
              eq(chatConversationsTable.kind, ChatConversationKind.ROOM),
            ),
          )
          .execute()
      }
    })
  }

  // The hand-over of a group needs the order of the members, which the foreign keys alone can't give. The user's
  // other memberships and their messages go with the user row.
  // Given the transaction of the user's delete, the chat goes with it or not at all, so a refused delete leaves it.
  async removeOfUser(userId: number, executor?: Executor): Promise<number[]> {
    if (executor) {
      return await this.removeOfUserIn(executor, userId)
    }
    return await this.db.transaction(
      async (transaction) => await this.removeOfUserIn(transaction, userId),
    )
  }

  private async removeOfUserIn(
    executor: Executor,
    userId: number,
  ): Promise<number[]> {
    const directs = await executor
      .select({ id: chatConversationsTable.id })
      .from(chatConversationsTable)
      .innerJoin(
        chatMembersTable,
        eq(chatMembersTable.conversationId, chatConversationsTable.id),
      )
      .where(
        and(
          eq(chatMembersTable.userId, userId),
          eq(chatConversationsTable.kind, ChatConversationKind.DIRECT),
        ),
      )
      .execute()
    const directIds = directs.map((row) => row.id)
    if (directIds.length) {
      await executor
        .delete(chatConversationsTable)
        .where(inArray(chatConversationsTable.id, directIds))
        .execute()
    }

    const owned = await executor
      .select({ id: chatConversationsTable.id })
      .from(chatConversationsTable)
      .where(
        and(
          eq(chatConversationsTable.ownerId, userId),
          eq(chatConversationsTable.kind, ChatConversationKind.GROUP),
        ),
      )
      .for('update')
      .execute()
    for (const { id } of owned) {
      await executor
        .delete(chatMembersTable)
        .where(
          and(
            eq(chatMembersTable.conversationId, id),
            eq(chatMembersTable.userId, userId),
          ),
        )
        .execute()
      const successor = await this.findLongestMember(executor, id)
      if (successor === null) {
        await executor
          .delete(chatConversationsTable)
          .where(eq(chatConversationsTable.id, id))
          .execute()
      } else {
        await executor
          .update(chatConversationsTable)
          .set({ ownerId: successor })
          .where(eq(chatConversationsTable.id, id))
          .execute()
      }
    }
    return [...directIds, ...owned.map((row) => row.id)]
  }
}

export type ReadMarkerConversation = Pick<ChatConversationsTable, 'id' | 'kind'>

// Shared with the message create, which moves the author's marker in its own transaction. The greater id wins, so a
// late request never moves the marker backwards. In a chat room the row only holds the marker, so a reader without one
// gets it. In a chat group or a direct message the row is the membership: a send or a read that passed its check
// before the member was removed must not insert it again, so only an existing row is moved.
export const moveReadMarker = async (
  executor: Executor,
  conversation: ReadMarkerConversation,
  userId: number,
  messageId: number,
): Promise<void> => {
  const lastReadMessageId = sql`greatest(coalesce(${chatMembersTable.lastReadMessageId}, 0), ${messageId})`
  if (conversation.kind !== ChatConversationKind.ROOM) {
    await executor
      .update(chatMembersTable)
      .set({ lastReadMessageId })
      .where(
        and(
          eq(chatMembersTable.conversationId, conversation.id),
          eq(chatMembersTable.userId, userId),
        ),
      )
      .execute()
    return
  }
  await executor
    .insert(chatMembersTable)
    .values({
      conversationId: conversation.id,
      userId,
      lastReadMessageId: messageId,
      joinedAt: new Date(),
    })
    .onDuplicateKeyUpdate({ set: { lastReadMessageId } })
    .execute()
}

export default ChatConversationsRepository

import type { MySql2Database } from 'drizzle-orm/mysql2'
import {
  and,
  asc,
  desc,
  eq,
  isNotNull,
  isNull,
  like,
  lt,
  ne,
  notInArray,
  or,
  sql,
  type SQLWrapper,
} from 'drizzle-orm'
import { alias } from 'drizzle-orm/mysql-core'
import {
  CHAT_SEARCH_PAGE_LIMIT,
  ChatConversationKind,
  type ChatSearchPayload,
} from '@repo/shared/src/api/general/chat/chat.schema'
import { UserStatus } from '@repo/shared/src/api/typeList.schema'
import escapeLike from '../../../helper/escapeLike'
import chatBlocksTable from '../../schema/chat/chatBlocks'
import chatConversationsTable from '../../schema/chat/chatConversations'
import chatMembersTable from '../../schema/chat/chatMembers'
import chatMessagesTable from '../../schema/chat/chatMessages'
import usersTable from '../../schema/users'

// The nickname is optional, the username stands in for it as everywhere else. Takes the columns, as an aliased users
// table has another type than the table.
const nicknameOf = (nickname: SQLWrapper, username: SQLWrapper) =>
  sql<string>`coalesce(${nickname}, ${username})`

// The users the viewer blocked, as a subquery so the sections filter in the database.
const blockedIdsQuery = (db: MySql2Database, viewerId: number) =>
  db
    .select({ id: chatBlocksTable.blockedId })
    .from(chatBlocksTable)
    .where(eq(chatBlocksTable.blockerId, viewerId))
type BlockedIdsQuery = ReturnType<typeof blockedIdsQuery>

class ChatSearchRepository {
  constructor(protected db: MySql2Database) {}

  // A LIKE scan on purpose: a party holds some ten thousand messages, and a FULLTEXT index would drop short words and
  // stopwords, which a search for a name or a callout must still find.
  async search(
    viewerId: number,
    term: string,
    before: number | undefined,
  ): Promise<ChatSearchPayload> {
    const pattern = `%${escapeLike(term)}%`
    const blockedIds = blockedIdsQuery(this.db, viewerId)
    const isFirstPage = before === undefined
    const users = await (isFirstPage
      ? this.findUsers(viewerId, pattern, blockedIds)
      : [])
    const groups = await (isFirstPage ? this.findGroups(viewerId, pattern) : [])
    const messages = await this.findMessages(
      viewerId,
      pattern,
      before,
      blockedIds,
    )
    return { users, groups, messages }
  }

  private async findUsers(
    viewerId: number,
    pattern: string,
    blockedIds: BlockedIdsQuery,
  ): Promise<ChatSearchPayload['users']> {
    const nickname = nicknameOf(usersTable.nickname, usersTable.username)
    return await this.db
      .select({ id: usersTable.id, nickname })
      .from(usersTable)
      .where(
        and(
          eq(usersTable.status, UserStatus.ACTIVE),
          ne(usersTable.id, viewerId),
          notInArray(usersTable.id, blockedIds),
          or(
            like(usersTable.nickname, pattern),
            like(usersTable.username, pattern),
          ),
        ),
      )
      .orderBy(asc(nickname), asc(usersTable.id))
      .limit(CHAT_SEARCH_PAGE_LIMIT)
      .execute()
  }

  private async findGroups(
    viewerId: number,
    pattern: string,
  ): Promise<ChatSearchPayload['groups']> {
    const rows = await this.db
      .select({
        id: chatConversationsTable.id,
        name: chatConversationsTable.name,
      })
      .from(chatConversationsTable)
      .innerJoin(
        chatMembersTable,
        and(
          eq(chatMembersTable.conversationId, chatConversationsTable.id),
          eq(chatMembersTable.userId, viewerId),
        ),
      )
      .where(
        and(
          eq(chatConversationsTable.kind, ChatConversationKind.GROUP),
          like(chatConversationsTable.name, pattern),
        ),
      )
      .orderBy(asc(chatConversationsTable.name), asc(chatConversationsTable.id))
      .limit(CHAT_SEARCH_PAGE_LIMIT)
      .execute()
    return rows.flatMap((row) =>
      row.name === null ? [] : [{ id: row.id, name: row.name }],
    )
  }

  private async findMessages(
    viewerId: number,
    pattern: string,
    before: number | undefined,
    blockedIds: BlockedIdsQuery,
  ): Promise<ChatSearchPayload['messages']> {
    const author = alias(usersTable, 'author')
    const partnerMember = alias(chatMembersTable, 'partnerMember')
    const partner = alias(usersTable, 'partner')
    const rows = await this.db
      .select({
        id: chatMessagesTable.id,
        conversationId: chatMessagesTable.conversationId,
        conversationKind: chatConversationsTable.kind,
        conversationName: chatConversationsTable.name,
        partnerName: nicknameOf(partner.nickname, partner.username),
        authorId: chatMessagesTable.authorId,
        authorName: nicknameOf(author.nickname, author.username),
        createdAt: chatMessagesTable.createdAt,
        body: chatMessagesTable.body,
      })
      .from(chatMessagesTable)
      .innerJoin(
        chatConversationsTable,
        eq(chatConversationsTable.id, chatMessagesTable.conversationId),
      )
      .innerJoin(author, eq(author.id, chatMessagesTable.authorId))
      .leftJoin(
        chatMembersTable,
        and(
          eq(chatMembersTable.conversationId, chatConversationsTable.id),
          eq(chatMembersTable.userId, viewerId),
        ),
      )
      .leftJoin(
        partnerMember,
        and(
          eq(partnerMember.conversationId, chatConversationsTable.id),
          ne(partnerMember.userId, viewerId),
          eq(chatConversationsTable.kind, ChatConversationKind.DIRECT),
        ),
      )
      .leftJoin(partner, eq(partner.id, partnerMember.userId))
      .where(
        and(
          like(chatMessagesTable.body, pattern),
          isNull(chatMessagesTable.deletedAt),
          notInArray(chatMessagesTable.authorId, blockedIds),
          before === undefined ? undefined : lt(chatMessagesTable.id, before),
          // The readable conversations are those of findForUser: every room, and a group or direct message only for
          // its members, a direct message once it is listed for them.
          or(
            eq(chatConversationsTable.kind, ChatConversationKind.ROOM),
            and(
              isNotNull(chatMembersTable.userId),
              or(
                ne(chatConversationsTable.kind, ChatConversationKind.DIRECT),
                isNotNull(chatConversationsTable.lastMessageId),
                isNotNull(chatMembersTable.openedAt),
              ),
            ),
          ),
        ),
      )
      .orderBy(desc(chatMessagesTable.id))
      .limit(CHAT_SEARCH_PAGE_LIMIT)
      .execute()
    return rows.map(({ partnerName, conversationName, createdAt, ...row }) => ({
      ...row,
      createdAt: createdAt.toISOString(),
      conversationName:
        row.conversationKind === ChatConversationKind.DIRECT
          ? partnerName
          : conversationName,
    }))
  }
}

export default ChatSearchRepository

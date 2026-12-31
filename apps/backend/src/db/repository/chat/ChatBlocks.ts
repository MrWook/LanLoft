import type { MySql2Database } from 'drizzle-orm/mysql2'
import { and, asc, eq, inArray, or, sql } from 'drizzle-orm'
import type { ChatUser } from '@repo/shared/src/api/general/chat/chat.schema'
import chatBlocksTable from '../../schema/chat/chatBlocks'
import usersTable from '../../schema/users'

class ChatBlocksRepository {
  constructor(protected db: MySql2Database) {}

  async findBlocked(blockerId: number): Promise<ChatUser[]> {
    const nickname = sql<string>`coalesce(${usersTable.nickname}, ${usersTable.username})`
    return await this.db
      .select({ id: usersTable.id, nickname })
      .from(chatBlocksTable)
      .innerJoin(usersTable, eq(usersTable.id, chatBlocksTable.blockedId))
      .where(eq(chatBlocksTable.blockerId, blockerId))
      .orderBy(asc(nickname), asc(usersTable.id))
      .execute()
  }

  async block(blockerId: number, blockedId: number): Promise<void> {
    await this.db
      .insert(chatBlocksTable)
      .ignore()
      .values({ blockerId, blockedId, createdAt: new Date() })
      .execute()
  }

  async unblock(blockerId: number, blockedId: number): Promise<boolean> {
    const [result] = await this.db
      .delete(chatBlocksTable)
      .where(
        and(
          eq(chatBlocksTable.blockerId, blockerId),
          eq(chatBlocksTable.blockedId, blockedId),
        ),
      )
      .execute()
    return result.affectedRows > 0
  }

  async isBlockedEitherWay(a: number, b: number): Promise<boolean> {
    const rows = await this.db
      .select({ blockerId: chatBlocksTable.blockerId })
      .from(chatBlocksTable)
      .where(
        or(
          and(
            eq(chatBlocksTable.blockerId, a),
            eq(chatBlocksTable.blockedId, b),
          ),
          and(
            eq(chatBlocksTable.blockerId, b),
            eq(chatBlocksTable.blockedId, a),
          ),
        ),
      )
      .limit(1)
      .execute()
    return rows.length > 0
  }

  // Who of the given users blocked the author, so a message of the author pings none of them.
  async findBlockersOf(
    authorId: number,
    among: readonly number[],
  ): Promise<number[]> {
    if (!among.length) {
      return []
    }
    const rows = await this.db
      .select({ blockerId: chatBlocksTable.blockerId })
      .from(chatBlocksTable)
      .where(
        and(
          eq(chatBlocksTable.blockedId, authorId),
          inArray(chatBlocksTable.blockerId, [...among]),
        ),
      )
      .orderBy(asc(chatBlocksTable.blockerId))
      .execute()
    return rows.map((row) => row.blockerId)
  }
}

export default ChatBlocksRepository

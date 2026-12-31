import { inArray, or } from 'drizzle-orm'
import ChatBlocksRepository from '../../../src/db/repository/chat/ChatBlocks'
import chatBlocksTable from '../../../src/db/schema/chat/chatBlocks'

class ChatBlocksTestRepository extends ChatBlocksRepository {
  // The chat specs share their tables with each other, so a spec removes only the blocks of its own users.
  async deleteOfUsers(userIds: readonly number[]) {
    if (!userIds.length) {
      return
    }
    await this.db
      .delete(chatBlocksTable)
      .where(
        or(
          inArray(chatBlocksTable.blockerId, [...userIds]),
          inArray(chatBlocksTable.blockedId, [...userIds]),
        ),
      )
      .execute()
  }
}

export default ChatBlocksTestRepository

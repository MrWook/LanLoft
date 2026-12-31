import { inArray } from 'drizzle-orm'
import GameFollowsRepository from '../../../src/db/repository/GameFollows'
import gameFollowsTable from '../../../src/db/schema/gameFollows'

class GameFollowsTestRepository extends GameFollowsRepository {
  // The specs share the table, so a spec removes only the follows of its own users.
  async deleteOfUsers(userIds: readonly number[]) {
    if (!userIds.length) {
      return
    }
    await this.db
      .delete(gameFollowsTable)
      .where(inArray(gameFollowsTable.userId, [...userIds]))
      .execute()
  }
}

export default GameFollowsTestRepository

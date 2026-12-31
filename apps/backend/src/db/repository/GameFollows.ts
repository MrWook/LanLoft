import type { MySql2Database } from 'drizzle-orm/mysql2'
import { and, asc, eq } from 'drizzle-orm'
import { UserStatus } from '@repo/shared/src/api/typeList.schema'
import gameFollowsTable from '../schema/gameFollows'
import gamesTable from '../schema/independent/games'
import usersTable from '../schema/users'

class GameFollowsRepository {
  constructor(protected db: MySql2Database) {}

  async findByUser(userId: number): Promise<string[]> {
    const rows = await this.db
      .select({ gameName: gameFollowsTable.gameName })
      .from(gameFollowsTable)
      .where(eq(gameFollowsTable.userId, userId))
      .orderBy(asc(gameFollowsTable.gameName))
      .execute()
    return rows.map((row) => row.gameName)
  }

  // False for a game that is not in the catalog; following a game twice changes nothing
  async add(userId: number, gameName: string): Promise<boolean> {
    const games = await this.db
      .select({ name: gamesTable.name })
      .from(gamesTable)
      .where(eq(gamesTable.name, gameName))
      .limit(1)
      .execute()
    // The catalog's collation decides which spelling counts, so the follow keeps the catalog's one
    const game = games.at(0)
    if (!game) {
      return false
    }
    await this.db
      .insert(gameFollowsTable)
      .ignore()
      .values({ userId, gameName: game.name, createdAt: new Date() })
      .execute()
    return true
  }

  async remove(userId: number, gameName: string): Promise<void> {
    await this.db
      .delete(gameFollowsTable)
      .where(
        and(
          eq(gameFollowsTable.userId, userId),
          eq(gameFollowsTable.gameName, gameName),
        ),
      )
      .execute()
  }

  // Only active users: someone who was deactivated or is still waiting for the approval gets nothing
  async findFollowers(gameName: string): Promise<number[]> {
    const rows = await this.db
      .select({ userId: gameFollowsTable.userId })
      .from(gameFollowsTable)
      .innerJoin(usersTable, eq(usersTable.id, gameFollowsTable.userId))
      .where(
        and(
          eq(gameFollowsTable.gameName, gameName),
          eq(usersTable.status, UserStatus.ACTIVE),
        ),
      )
      .orderBy(asc(gameFollowsTable.userId))
      .execute()
    return rows.map((row) => row.userId)
  }
}

export default GameFollowsRepository

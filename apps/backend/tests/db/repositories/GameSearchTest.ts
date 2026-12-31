import GameSearchRepository from '../../../src/db/repository/GameSearch'
import gameSearchTable, {
  GameSearchTable,
  GameSearchTableNew,
} from '../../../src/db/schema/gameSearch'
import gameSearchUsersTable from '../../../src/db/schema/gameSearchUsers'
import { asc, eq } from 'drizzle-orm'
import { GameSearchStatus } from '@repo/shared/src/api/gaming/gameSearch/gameSearchTypes'

class GameSearchTestRepository extends GameSearchRepository {
  // The creator joins first, the other players a second apart in the given order, so the join order doesn't depend on
  // the user ids
  async seedSearch(
    creatorUserId: number,
    overrides?: Partial<GameSearchTableNew>,
    otherPlayerIds: number[] = [],
  ): Promise<number> {
    const now = new Date()
    const values = {
      gameName: 'Counter-Strike 2',
      maxPlayers: 4,
      status: GameSearchStatus.OPEN,
      createdAt: now,
      statusChangedAt: now,
      ...overrides,
      creatorUserId,
    }
    const [{ id }] = await this.db
      .insert(gameSearchTable)
      .values(values)
      .$returningId()
    await this.db
      .insert(gameSearchUsersTable)
      .values(
        [creatorUserId, ...otherPlayerIds].map((userId, index) => ({
          gameSearchId: id,
          userId,
          joinedAt: new Date(values.createdAt.getTime() + index * 1000),
        })),
      )
      .execute()
    return id
  }

  async findPlayers(id: number): Promise<{ userId: number; joinedAt: Date }[]> {
    return await this.db
      .select({
        userId: gameSearchUsersTable.userId,
        joinedAt: gameSearchUsersTable.joinedAt,
      })
      .from(gameSearchUsersTable)
      .where(eq(gameSearchUsersTable.gameSearchId, id))
      .orderBy(
        asc(gameSearchUsersTable.joinedAt),
        asc(gameSearchUsersTable.userId),
      )
      .execute()
  }

  async findPlayerIds(id: number): Promise<number[]> {
    const players = await this.findPlayers(id)
    return players.map((player) => player.userId)
  }

  async findSearch(id: number): Promise<GameSearchTable | null> {
    const result = await this.db
      .select()
      .from(gameSearchTable)
      .where(eq(gameSearchTable.id, id))
      .execute()
    return result[0] ?? null
  }

  async deleteSearch(id: number): Promise<void> {
    await this.db
      .delete(gameSearchTable)
      .where(eq(gameSearchTable.id, id))
      .execute()
  }
}

export default GameSearchTestRepository

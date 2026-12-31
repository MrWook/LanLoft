import type { MySql2Database } from 'drizzle-orm/mysql2'
import { and, asc, desc, eq, inArray } from 'drizzle-orm'
import gameSearchTable from '../schema/gameSearch'
import gameSearchUsersTable from '../schema/gameSearchUsers'
import gamesTable from '../schema/independent/games'
import usersTable from '../schema/users'
import GameSearchError from '../../services/gameSearch/GameSearchError'
import { ErrorCodes } from '../../fastify/errors/customErrors'
import { GameSearchStatus } from '@repo/shared/src/api/gaming/gameSearch/gameSearchTypes'
import type {
  GameSearchEntry,
  GameSearchPlayer,
} from '@repo/shared/src/api/gaming/gameSearch/gameSearchList.schema'

// The searches that are listed; a done one stays in the database only
const ACTIVE_STATUSES = [GameSearchStatus.OPEN, GameSearchStatus.RUNNING]

class GameSearchRepository {
  constructor(protected db: MySql2Database) {}

  // The open searches and then the running ones, each newest first, with their players in the order they joined
  async findActive(): Promise<GameSearchEntry[]> {
    const searches = await this.db
      .select({
        id: gameSearchTable.id,
        gameName: gameSearchTable.gameName,
        gameEtiId: gamesTable.etiId,
        note: gameSearchTable.note,
        maxPlayers: gameSearchTable.maxPlayers,
        status: gameSearchTable.status,
        creatorUserId: gameSearchTable.creatorUserId,
        createdAt: gameSearchTable.createdAt,
        statusChangedAt: gameSearchTable.statusChangedAt,
      })
      .from(gameSearchTable)
      .innerJoin(gamesTable, eq(gamesTable.name, gameSearchTable.gameName))
      .where(inArray(gameSearchTable.status, ACTIVE_STATUSES))
      // an enum sorts by the position of its value, which puts open before running
      .orderBy(
        asc(gameSearchTable.status),
        desc(gameSearchTable.createdAt),
        desc(gameSearchTable.id),
      )
      .execute()
    if (!searches.length) {
      return []
    }

    const players = await this.db
      .select({
        gameSearchId: gameSearchUsersTable.gameSearchId,
        id: usersTable.id,
        username: usersTable.username,
      })
      .from(gameSearchUsersTable)
      .innerJoin(usersTable, eq(usersTable.id, gameSearchUsersTable.userId))
      .where(
        inArray(
          gameSearchUsersTable.gameSearchId,
          searches.map((search) => search.id),
        ),
      )
      .orderBy(
        asc(gameSearchUsersTable.joinedAt),
        asc(gameSearchUsersTable.userId),
      )
      .execute()
    const playersBySearch = new Map<number, GameSearchPlayer[]>()
    for (const { gameSearchId, ...player } of players) {
      const searchPlayers = playersBySearch.get(gameSearchId) ?? []
      searchPlayers.push(player)
      playersBySearch.set(gameSearchId, searchPlayers)
    }

    return searches.map(({ createdAt, statusChangedAt, ...search }) => ({
      ...search,
      createdAt: createdAt.toISOString(),
      statusChangedAt: statusChangedAt.toISOString(),
      players: playersBySearch.get(search.id) ?? [],
    }))
  }

  // Posts an open search with the user as its creator and first player. Refuses a game that isn't in the catalog and a
  // user who has an open or running search already; locks the user's row, so two posts at once can't both pass that
  // check.
  async create(
    userId: number,
    search: { gameName: string; note: string; maxPlayers: number },
    now: Date,
  ): Promise<{ id: number }> {
    return await this.db.transaction(
      async (transaction) => {
        await transaction
          .select({ id: usersTable.id })
          .from(usersTable)
          .where(eq(usersTable.id, userId))
          .for('update')
          .execute()

        // the collation compares without case, so the search stores the catalog's spelling rather than the one typed
        const games = await transaction
          .select({ name: gamesTable.name })
          .from(gamesTable)
          .where(eq(gamesTable.name, search.gameName))
          .execute()
        if (!games.length) {
          throw new GameSearchError(ErrorCodes.gameDoesNotExists)
        }

        const activeSearches = await transaction
          .select({ id: gameSearchTable.id })
          .from(gameSearchTable)
          .where(
            and(
              eq(gameSearchTable.creatorUserId, userId),
              inArray(gameSearchTable.status, ACTIVE_STATUSES),
            ),
          )
          .limit(1)
          .execute()
        if (activeSearches.length) {
          throw new GameSearchError(ErrorCodes.gameSearchAlreadyCreated)
        }

        const [{ id }] = await transaction
          .insert(gameSearchTable)
          .values({
            gameName: games[0].name,
            note: search.note,
            maxPlayers: search.maxPlayers,
            status: GameSearchStatus.OPEN,
            creatorUserId: userId,
            createdAt: now,
            statusChangedAt: now,
          })
          .$returningId()
        await transaction
          .insert(gameSearchUsersTable)
          .values({ gameSearchId: id, userId, joinedAt: now })
          .execute()
        return { id }
      },
      { isolationLevel: 'read committed' },
    )
  }

  // Its players go with it
  async remove(id: number): Promise<boolean> {
    const result = await this.db
      .delete(gameSearchTable)
      .where(eq(gameSearchTable.id, id))
      .execute()
    return result[0].affectedRows > 0
  }
}

export default GameSearchRepository

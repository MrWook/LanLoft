import type { MySql2Database } from 'drizzle-orm/mysql2'
import { and, asc, desc, eq, inArray, lt, or, sql } from 'drizzle-orm'
import { subHours } from 'date-fns'
import gameSearchTable, { type GameSearchTable } from '../schema/gameSearch'
import gameSearchUsersTable from '../schema/gameSearchUsers'
import gamesTable from '../schema/independent/games'
import usersTable from '../schema/users'
import isMissingReference from '../isMissingReference'
import syncSearchGroup from '../../services/chat/syncSearchGroup'
import {
  type FeatureGroupChange,
  noFeatureGroupChange,
} from '../../services/chat/syncFeatureGroup'
import GameSearchError from '../../services/gameSearch/GameSearchError'
import { ErrorCodes } from '../../fastify/errors/customErrors'
import {
  GAME_SEARCH_OPEN_HOURS,
  GAME_SEARCH_RUNNING_HOURS,
  GameSearchStatus,
  isGameSearchStatusChangeAllowed,
} from '@repo/shared/src/api/gaming/gameSearch/gameSearchTypes'
import type {
  GameSearchEntry,
  GameSearchPlayer,
} from '@repo/shared/src/api/gaming/gameSearch/gameSearchList.schema'

type Transaction = Parameters<Parameters<MySql2Database['transaction']>[0]>[0]

type LockedSearch = Pick<
  GameSearchTable,
  'status' | 'maxPlayers' | 'creatorUserId'
>

export interface ClosedGameSearch {
  id: number
  game: string
  userIds: number[]
}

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
        // the nickname a user chose, as the other pages show it, else their username
        displayName: sql<string>`coalesce(${usersTable.nickname}, ${usersTable.username})`,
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
  ): Promise<{ id: number; gameName: string }> {
    return await this.db.transaction(
      async (transaction) => {
        await this.lockUser(transaction, userId)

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

        // The read above locks nothing, so a merge can delete the game before the insert, whose foreign key check then
        // waits for the merge and fails once it commits
        let inserted: { id: number }[]
        try {
          inserted = await transaction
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
        } catch (error) {
          if (
            isMissingReference(error, 'gameSearch_gameName_games_name_fkey')
          ) {
            throw new GameSearchError(ErrorCodes.gameDoesNotExists)
          }
          throw error
        }
        const [{ id }] = inserted
        await transaction
          .insert(gameSearchUsersTable)
          .values({ gameSearchId: id, userId, joinedAt: now })
          .execute()
        return { id, gameName: games[0].name }
      },
      { isolationLevel: 'read committed' },
    )
  }

  // Adds the user to an open search with a free slot. A player who joins again changes nothing, so a double click
  // isn't an error. Resolves how the search's chat group changed, for the route to publish once the transaction
  // committed.
  async join(
    id: number,
    userId: number,
    now: Date,
  ): Promise<FeatureGroupChange> {
    return await this.withLockedSearch(id, async (transaction, search) => {
      const players = await transaction
        .select({ userId: gameSearchUsersTable.userId })
        .from(gameSearchUsersTable)
        .where(eq(gameSearchUsersTable.gameSearchId, id))
        .execute()
      if (players.some((player) => player.userId === userId)) {
        return noFeatureGroupChange()
      }
      if (search.status !== GameSearchStatus.OPEN) {
        throw new GameSearchError(ErrorCodes.gameSearchNotOpen)
      }
      if (players.length >= search.maxPlayers) {
        throw new GameSearchError(ErrorCodes.gameSearchFull)
      }

      await this.lockUser(transaction, userId)
      await transaction
        .insert(gameSearchUsersTable)
        .values({ gameSearchId: id, userId, joinedAt: now })
        .execute()
      return await syncSearchGroup(transaction, id)
    })
  }

  // Takes the user out of the search; a user who isn't a player changes nothing. The creator can't leave, they cancel
  // or finish the search instead. Resolves how the search's chat group changed.
  async leave(id: number, userId: number): Promise<FeatureGroupChange> {
    return await this.withLockedSearch(id, async (transaction, search) => {
      if (search.creatorUserId === userId) {
        throw new GameSearchError(ErrorCodes.gameSearchCreatorCannotLeave)
      }

      await transaction
        .delete(gameSearchUsersTable)
        .where(
          and(
            eq(gameSearchUsersTable.gameSearchId, id),
            eq(gameSearchUsersTable.userId, userId),
          ),
        )
        .execute()
      return await syncSearchGroup(transaction, id)
    })
  }

  // The creator starts, reopens, cancels or finishes the search; the auto-close counts from the time of the change
  async updateStatus(
    id: number,
    userId: number,
    status: GameSearchStatus,
    now: Date,
  ): Promise<void> {
    await this.withLockedSearch(id, async (transaction, search) => {
      if (search.creatorUserId !== userId) {
        throw new GameSearchError(ErrorCodes.gameSearchNotCreator)
      }
      if (!isGameSearchStatusChangeAllowed(search.status, status)) {
        throw new GameSearchError(ErrorCodes.gameSearchStatusInvalid)
      }

      await transaction
        .update(gameSearchTable)
        .set({ status, statusChangedAt: now })
        .where(eq(gameSearchTable.id, id))
        .execute()
    })
  }

  // Sets the open searches whose status last changed more than GAME_SEARCH_OPEN_HOURS ago, and the running ones more
  // than GAME_SEARCH_RUNNING_HOURS ago, to done; resolves the searches it closed with their game and players
  async closeStale(now: Date): Promise<ClosedGameSearch[]> {
    const isStale = or(
      and(
        eq(gameSearchTable.status, GameSearchStatus.OPEN),
        lt(
          gameSearchTable.statusChangedAt,
          subHours(now, GAME_SEARCH_OPEN_HOURS),
        ),
      ),
      and(
        eq(gameSearchTable.status, GameSearchStatus.RUNNING),
        lt(
          gameSearchTable.statusChangedAt,
          subHours(now, GAME_SEARCH_RUNNING_HOURS),
        ),
      ),
    )

    // finds the stale searches without locking and updates them by id, so the update locks the rows before their
    // status index records, as the status changes do; an update that went through the status index would lock in the
    // reverse order and could deadlock with them. The update checks the staleness again under the lock, so a search
    // started or reopened in between stays as it is.
    // the rows are read before the update, as reading them back by the change time would never match: the database
    // stores whole seconds, and now carries milliseconds
    const stale = await this.db
      .select({ id: gameSearchTable.id, game: gameSearchTable.gameName })
      .from(gameSearchTable)
      .where(isStale)
      .execute()
    if (!stale.length) {
      return []
    }

    // one update per search, as only its affected rows tell whether this one closed it or whether it was started or
    // reopened in between, whose players must not hear that it closed
    const updated = await Promise.all(
      stale.map(async (search) => {
        const result = await this.db
          .update(gameSearchTable)
          .set({ status: GameSearchStatus.DONE, statusChangedAt: now })
          .where(and(eq(gameSearchTable.id, search.id), isStale))
          .execute()
        return result[0].affectedRows > 0
      }),
    )
    const closed = stale.filter((_, index) => updated[index])
    if (!closed.length) {
      return []
    }

    const players = await this.db
      .select({
        gameSearchId: gameSearchUsersTable.gameSearchId,
        userId: gameSearchUsersTable.userId,
      })
      .from(gameSearchUsersTable)
      .where(
        inArray(
          gameSearchUsersTable.gameSearchId,
          closed.map((search) => search.id),
        ),
      )
      .orderBy(
        asc(gameSearchUsersTable.joinedAt),
        asc(gameSearchUsersTable.userId),
      )
      .execute()
    return closed.map((search) => ({
      ...search,
      userIds: players
        .filter((player) => player.gameSearchId === search.id)
        .map((player) => player.userId),
    }))
  }

  // Its players go with it
  async remove(id: number): Promise<boolean> {
    const result = await this.db
      .delete(gameSearchTable)
      .where(eq(gameSearchTable.id, id))
      .execute()
    return result[0].affectedRows > 0
  }

  // Locks the search's row for the whole action, so joins, leaves and status changes of one search happen one after
  // the other: joins at once can't pass its player count, and a join can't slip into a search that is being started
  private async withLockedSearch<T>(
    id: number,
    action: (transaction: Transaction, search: LockedSearch) => Promise<T>,
  ): Promise<T> {
    return await this.db.transaction(
      async (transaction) => {
        const searches = await transaction
          .select({
            status: gameSearchTable.status,
            maxPlayers: gameSearchTable.maxPlayers,
            creatorUserId: gameSearchTable.creatorUserId,
          })
          .from(gameSearchTable)
          .where(eq(gameSearchTable.id, id))
          .for('update')
          .execute()
        if (!searches.length) {
          throw new GameSearchError(ErrorCodes.notFound)
        }
        return await action(transaction, searches[0])
      },
      { isolationLevel: 'read committed' },
    )
  }

  // Refuses a user who no longer exists, whom an admin deleted while their login is still valid, rather than failing
  // on the foreign key; the lock keeps such a deletion from landing between this check and the insert that follows
  private async lockUser(transaction: Transaction, userId: number) {
    const users = await transaction
      .select({ id: usersTable.id })
      .from(usersTable)
      .where(eq(usersTable.id, userId))
      .for('update')
      .execute()
    if (!users.length) {
      throw new GameSearchError(ErrorCodes.notFound)
    }
  }
}

export default GameSearchRepository

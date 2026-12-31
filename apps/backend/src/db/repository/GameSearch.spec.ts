import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import mysql, { type Pool, type RowDataPacket } from 'mysql2/promise'
import { drizzle, type MySql2Database } from 'drizzle-orm/mysql2'
import { eq } from 'drizzle-orm'
import GameSearchRepository, { type ClosedGameSearch } from './GameSearch'
import GameSearchTestRepository from '~/tests/db/repositories/GameSearchTest'
import GamesTestRepository from '~/tests/db/repositories/GamesTest'
import UsersTestRepository from '~/tests/db/repositories/UsersTest'
import PermissionGroupsTestRepository from '~/tests/db/repositories/PermissionGroupsTest'
import getDrizzleClient, { DrizzleSetup } from '~/tests/setup/getDrizzleClient'
import gameSearchTable from '~/src/db/schema/gameSearch'
import GameSearchError from '~/src/services/gameSearch/GameSearchError'
import { ErrorCodes } from '~/src/fastify/errors/customErrors'
import { GameSearchStatus } from '@repo/shared/src/api/gaming/gameSearch/gameSearchTypes'

// The columns are datetimes without fractions, so a time to compare with has whole seconds
const nowInSeconds = () => new Date(Math.floor(Date.now() / 1000) * 1000)

const secondsBefore = (date: Date, seconds: number) =>
  new Date(date.getTime() - seconds * 1000)

const minutesBefore = (date: Date, minutes: number) =>
  secondsBefore(date, minutes * 60)

describe('GameSearchRepository', () => {
  let drizzleSetup: DrizzleSetup
  let repository: GameSearchTestRepository
  let gamesRepository: GamesTestRepository
  let usersRepository: UsersTestRepository
  let permissionGroupsRepository: PermissionGroupsTestRepository
  let permissionGroupId: number

  // The specs share one database and run in parallel, so every test works with the searches and users it created and
  // removes them again. The games are this spec's own: no other spec uses these names.
  let createdSearchIds: number[] = []
  let createdUserIds: number[] = []

  const seedUser = async () => {
    const user = await usersRepository.seedEntry({ permissionGroupId })
    createdUserIds.push(user.id)
    return user
  }

  const seedSearch = async (
    ...args: Parameters<GameSearchTestRepository['seedSearch']>
  ) => {
    const id = await repository.seedSearch(...args)
    createdSearchIds.push(id)
    return id
  }

  const setStatus = async (id: number, status: GameSearchStatus) => {
    await drizzleSetup.db
      .update(gameSearchTable)
      .set({ status })
      .where(eq(gameSearchTable.id, id))
      .execute()
  }

  // The listed searches this test created, in the order of the list
  const findOwnActive = async () => {
    const searches = await repository.findActive()
    return searches.filter((search) => createdSearchIds.includes(search.id))
  }

  const expectGameSearchError = async (
    promise: Promise<unknown>,
    code: ErrorCodes,
  ) => {
    const error = await promise.then(
      () => null,
      (reason: unknown) => reason,
    )
    expect(error).toBeInstanceOf(GameSearchError)
    expect((error as GameSearchError).code).toBe(code)
  }

  const newSearch = {
    gameName: 'Counter-Strike 2',
    note: 'Wingman',
    maxPlayers: 2,
  }

  beforeAll(async () => {
    drizzleSetup = await getDrizzleClient()
    repository = new GameSearchTestRepository(drizzleSetup.db)
    gamesRepository = new GamesTestRepository(drizzleSetup.db)
    usersRepository = new UsersTestRepository(drizzleSetup.db)
    permissionGroupsRepository = new PermissionGroupsTestRepository(
      drizzleSetup.db,
    )
    permissionGroupId = (await permissionGroupsRepository.seedEntry()).id
    await gamesRepository.seedEntry({
      name: 'Counter-Strike 2',
      gamedigId: 'counterstrike2',
      etiId: null,
    })
    await gamesRepository.seedEntry({
      name: 'Rocket League',
      gamedigId: null,
      etiId: 'rocket',
    })
  })

  afterEach(async () => {
    for (const id of createdSearchIds) {
      await repository.deleteSearch(id)
    }
    for (const id of createdUserIds) {
      await usersRepository.deleteEntry(id)
    }
    createdSearchIds = []
    createdUserIds = []
  })

  afterAll(async () => {
    await gamesRepository.deleteEntry('Counter-Strike 2')
    await gamesRepository.deleteEntry('Rocket League')
    await permissionGroupsRepository.deleteEntry(permissionGroupId)
    await drizzleSetup.stop()
  })

  describe('findActive', () => {
    it('should list the open searches and then the running ones, each newest first, with their players in join order', async () => {
      const now = nowInSeconds()
      const creator = await seedUser()
      const firstPlayer = await seedUser()
      const secondPlayer = await seedUser()
      const olderOpenId = await seedSearch(
        creator.id,
        {
          gameName: 'Rocket League',
          note: 'Ranked',
          maxPlayers: 3,
          createdAt: minutesBefore(now, 3),
          statusChangedAt: minutesBefore(now, 2),
        },
        // joined in another order than their ids
        [secondPlayer.id, firstPlayer.id],
      )
      const newerOpenId = await seedSearch(firstPlayer.id, {
        createdAt: minutesBefore(now, 1),
        statusChangedAt: minutesBefore(now, 1),
      })
      const runningId = await seedSearch(secondPlayer.id, {
        status: GameSearchStatus.RUNNING,
        createdAt: now,
        statusChangedAt: now,
      })
      const doneId = await seedSearch(creator.id, {
        status: GameSearchStatus.DONE,
      })

      const searches = await findOwnActive()

      expect(searches.map((search) => search.id)).toEqual([
        newerOpenId,
        olderOpenId,
        runningId,
      ])
      expect(searches.map((search) => search.id)).not.toContain(doneId)
      expect(searches[1]).toEqual({
        id: olderOpenId,
        gameName: 'Rocket League',
        gameEtiId: 'rocket',
        note: 'Ranked',
        maxPlayers: 3,
        status: GameSearchStatus.OPEN,
        creatorUserId: creator.id,
        createdAt: minutesBefore(now, 3).toISOString(),
        statusChangedAt: minutesBefore(now, 2).toISOString(),
        players: [
          { id: creator.id, displayName: creator.username },
          { id: secondPlayer.id, displayName: secondPlayer.username },
          { id: firstPlayer.id, displayName: firstPlayer.username },
        ],
      })
      expect(searches[0]).toMatchObject({
        gameName: 'Counter-Strike 2',
        gameEtiId: null,
        note: '',
        status: GameSearchStatus.OPEN,
        players: [{ id: firstPlayer.id, displayName: firstPlayer.username }],
      })
      expect(searches[2]).toMatchObject({
        status: GameSearchStatus.RUNNING,
        players: [{ id: secondPlayer.id, displayName: secondPlayer.username }],
      })
    })

    it('should name a player by their nickname when they have one', async () => {
      const creator = await usersRepository.seedEntry({
        permissionGroupId,
        nickname: 'Fragger',
      })
      createdUserIds.push(creator.id)
      await seedSearch(creator.id)

      const [search] = await findOwnActive()

      expect(search.players).toEqual([
        { id: creator.id, displayName: 'Fragger' },
      ])
    })
  })

  describe('create', () => {
    it('should store an open search with the creator as its only player', async () => {
      const now = nowInSeconds()
      const user = await seedUser()

      const { id } = await repository.create(user.id, newSearch, now)
      createdSearchIds.push(id)

      expect(await repository.findSearch(id)).toEqual({
        id,
        gameName: 'Counter-Strike 2',
        note: 'Wingman',
        maxPlayers: 2,
        status: GameSearchStatus.OPEN,
        creatorUserId: user.id,
        createdAt: now,
        statusChangedAt: now,
      })
      expect(await repository.findPlayerIds(id)).toEqual([user.id])
    })

    it('should store the spelling of the catalog for a game typed in another case', async () => {
      const user = await seedUser()

      const { id } = await repository.create(
        user.id,
        { ...newSearch, gameName: 'counter-strike 2' },
        nowInSeconds(),
      )
      createdSearchIds.push(id)

      expect((await repository.findSearch(id))?.gameName).toBe(
        'Counter-Strike 2',
      )
    })

    it('should refuse a game that is not in the catalog', async () => {
      const user = await seedUser()

      await expectGameSearchError(
        repository.create(
          user.id,
          { ...newSearch, gameName: 'Counter-Strike 3' },
          nowInSeconds(),
        ),
        ErrorCodes.gameDoesNotExists,
      )
      const searches = await repository.findActive()
      expect(
        searches.filter((search) => search.creatorUserId === user.id),
      ).toEqual([])
    })

    it('should refuse a second search while the first is open or running and take one once it is done', async () => {
      const user = await seedUser()
      const firstId = await seedSearch(user.id)

      await expectGameSearchError(
        repository.create(user.id, newSearch, nowInSeconds()),
        ErrorCodes.gameSearchAlreadyCreated,
      )
      await setStatus(firstId, GameSearchStatus.RUNNING)
      await expectGameSearchError(
        repository.create(user.id, newSearch, nowInSeconds()),
        ErrorCodes.gameSearchAlreadyCreated,
      )
      await setStatus(firstId, GameSearchStatus.DONE)
      const { id } = await repository.create(user.id, newSearch, nowInSeconds())
      createdSearchIds.push(id)

      expect(await repository.findSearch(id)).toMatchObject({
        creatorUserId: user.id,
        status: GameSearchStatus.OPEN,
      })
    })

    it('should refuse a user who was deleted while still logged in', async () => {
      const user = await seedUser()
      await usersRepository.deleteEntry(user.id)

      await expectGameSearchError(
        repository.create(user.id, newSearch, nowInSeconds()),
        ErrorCodes.notFound,
      )
      const searches = await repository.findActive()
      expect(
        searches.filter((search) => search.creatorUserId === user.id),
      ).toEqual([])
    })
  })

  describe('join', () => {
    it('should add the player at the given time and change nothing when they join again', async () => {
      const now = nowInSeconds()
      const creator = await seedUser()
      const player = await seedUser()
      // the second player fills it, so joining again works on a full search too
      const id = await seedSearch(creator.id, {
        maxPlayers: 2,
        createdAt: minutesBefore(now, 5),
        statusChangedAt: minutesBefore(now, 5),
      })

      await repository.join(id, player.id, now)

      const players = [
        { userId: creator.id, joinedAt: minutesBefore(now, 5) },
        { userId: player.id, joinedAt: now },
      ]
      expect(await repository.findPlayers(id)).toEqual(players)

      const aMinuteLater = new Date(now.getTime() + 60 * 1000)
      await repository.join(id, player.id, aMinuteLater)

      expect(await repository.findPlayers(id)).toEqual(players)
    })

    it('should refuse a full search', async () => {
      const creator = await seedUser()
      const player = await seedUser()
      const latecomer = await seedUser()
      const id = await seedSearch(creator.id, { maxPlayers: 2 }, [player.id])

      await expectGameSearchError(
        repository.join(id, latecomer.id, nowInSeconds()),
        ErrorCodes.gameSearchFull,
      )
      expect(await repository.findPlayerIds(id)).toEqual([
        creator.id,
        player.id,
      ])
    })

    it('should refuse a running and a done search', async () => {
      const creator = await seedUser()
      const latecomer = await seedUser()
      const runningId = await seedSearch(creator.id, {
        status: GameSearchStatus.RUNNING,
      })
      const doneId = await seedSearch(creator.id, {
        status: GameSearchStatus.DONE,
      })

      await expectGameSearchError(
        repository.join(runningId, latecomer.id, nowInSeconds()),
        ErrorCodes.gameSearchNotOpen,
      )
      await expectGameSearchError(
        repository.join(doneId, latecomer.id, nowInSeconds()),
        ErrorCodes.gameSearchNotOpen,
      )
      expect(await repository.findPlayerIds(runningId)).toEqual([creator.id])
      expect(await repository.findPlayerIds(doneId)).toEqual([creator.id])
    })

    it('should refuse a search that does not exist', async () => {
      const user = await seedUser()

      await expectGameSearchError(
        repository.join(999999, user.id, nowInSeconds()),
        ErrorCodes.notFound,
      )
    })

    it('should refuse a user who was deleted while still logged in', async () => {
      const creator = await seedUser()
      const user = await seedUser()
      const id = await seedSearch(creator.id)
      await usersRepository.deleteEntry(user.id)

      await expectGameSearchError(
        repository.join(id, user.id, nowInSeconds()),
        ErrorCodes.notFound,
      )
      expect(await repository.findPlayerIds(id)).toEqual([creator.id])
    })
  })

  describe('leave', () => {
    it('should take a player out of an open and of a running search', async () => {
      const creator = await seedUser()
      const player = await seedUser()
      const openId = await seedSearch(creator.id, {}, [player.id])
      const runningId = await seedSearch(
        creator.id,
        { status: GameSearchStatus.RUNNING },
        [player.id],
      )

      await repository.leave(openId, player.id)
      await repository.leave(runningId, player.id)

      expect(await repository.findPlayerIds(openId)).toEqual([creator.id])
      expect(await repository.findPlayerIds(runningId)).toEqual([creator.id])
    })

    it('should change nothing for a user who is not a player', async () => {
      const creator = await seedUser()
      const player = await seedUser()
      const stranger = await seedUser()
      const id = await seedSearch(creator.id, {}, [player.id])

      await repository.leave(id, stranger.id)

      expect(await repository.findPlayerIds(id)).toEqual([
        creator.id,
        player.id,
      ])
    })

    it('should refuse the creator', async () => {
      const creator = await seedUser()
      const id = await seedSearch(creator.id)

      await expectGameSearchError(
        repository.leave(id, creator.id),
        ErrorCodes.gameSearchCreatorCannotLeave,
      )
      expect(await repository.findPlayerIds(id)).toEqual([creator.id])
    })

    it('should refuse a search that does not exist', async () => {
      const user = await seedUser()

      await expectGameSearchError(
        repository.leave(999999, user.id),
        ErrorCodes.notFound,
      )
    })
  })

  describe('updateStatus', () => {
    it('should let the creator start, reopen and finish the search, storing when the status changed', async () => {
      const now = nowInSeconds()
      const creator = await seedUser()
      const id = await seedSearch(creator.id, {
        createdAt: minutesBefore(now, 40),
        statusChangedAt: minutesBefore(now, 40),
      })
      const changes = [
        {
          status: GameSearchStatus.RUNNING,
          statusChangedAt: minutesBefore(now, 30),
        },
        {
          status: GameSearchStatus.OPEN,
          statusChangedAt: minutesBefore(now, 20),
        },
        {
          status: GameSearchStatus.RUNNING,
          statusChangedAt: minutesBefore(now, 10),
        },
        { status: GameSearchStatus.DONE, statusChangedAt: now },
      ]

      for (const { status, statusChangedAt } of changes) {
        await repository.updateStatus(id, creator.id, status, statusChangedAt)

        expect(await repository.findSearch(id)).toMatchObject({
          status,
          statusChangedAt,
          createdAt: minutesBefore(now, 40),
        })
      }
    })

    it('should refuse to change a done search', async () => {
      const now = nowInSeconds()
      const creator = await seedUser()
      const id = await seedSearch(creator.id, {
        status: GameSearchStatus.DONE,
        statusChangedAt: minutesBefore(now, 10),
      })

      await expectGameSearchError(
        repository.updateStatus(id, creator.id, GameSearchStatus.OPEN, now),
        ErrorCodes.gameSearchStatusInvalid,
      )
      expect(await repository.findSearch(id)).toMatchObject({
        status: GameSearchStatus.DONE,
        statusChangedAt: minutesBefore(now, 10),
      })
    })

    it('should refuse a user who is not the creator', async () => {
      const now = nowInSeconds()
      const creator = await seedUser()
      const player = await seedUser()
      const id = await seedSearch(
        creator.id,
        { statusChangedAt: minutesBefore(now, 10) },
        [player.id],
      )

      await expectGameSearchError(
        repository.updateStatus(id, player.id, GameSearchStatus.RUNNING, now),
        ErrorCodes.gameSearchNotCreator,
      )
      expect(await repository.findSearch(id)).toMatchObject({
        status: GameSearchStatus.OPEN,
        statusChangedAt: minutesBefore(now, 10),
      })
    })

    it('should refuse a search that does not exist', async () => {
      const user = await seedUser()

      await expectGameSearchError(
        repository.updateStatus(
          999999,
          user.id,
          GameSearchStatus.RUNNING,
          nowInSeconds(),
        ),
        ErrorCodes.notFound,
      )
    })
  })

  describe('closeStale', () => {
    // The searches are seeded relative to the real time: closing at a time far ahead would also close the searches of
    // the specs running alongside
    it('should close the open searches after 2 hours and the running ones after 6 hours since their last status change', async () => {
      const now = nowInSeconds()
      const creator = await seedUser()
      const seedChangedAt = async (
        status: GameSearchStatus,
        statusChangedAt: Date,
        createdAt = statusChangedAt,
      ) => await seedSearch(creator.id, { status, statusChangedAt, createdAt })
      const staleOpenId = await seedChangedAt(
        GameSearchStatus.OPEN,
        secondsBefore(now, 2 * 60 * 60 + 1),
      )
      const openId = await seedChangedAt(
        GameSearchStatus.OPEN,
        minutesBefore(now, 119),
      )
      const reopenedId = await seedChangedAt(
        GameSearchStatus.OPEN,
        minutesBefore(now, 10),
        minutesBefore(now, 3 * 60),
      )
      const runningId = await seedChangedAt(
        GameSearchStatus.RUNNING,
        minutesBefore(now, 5 * 60),
      )
      const staleRunningId = await seedChangedAt(
        GameSearchStatus.RUNNING,
        secondsBefore(now, 6 * 60 * 60 + 1),
      )
      const doneId = await seedChangedAt(
        GameSearchStatus.DONE,
        minutesBefore(now, 7 * 60),
      )

      const closed = await repository.closeStale(now)

      expect(closed).toEqual(
        expect.arrayContaining([
          { id: staleOpenId, game: 'Counter-Strike 2', userIds: [creator.id] },
          {
            id: staleRunningId,
            game: 'Counter-Strike 2',
            userIds: [creator.id],
          },
        ]),
      )
      expect(closed.map((search) => search.id)).not.toContain(openId)
      const stateOf = async (id: number) => {
        const search = await repository.findSearch(id)
        return {
          status: search?.status,
          statusChangedAt: search?.statusChangedAt,
        }
      }
      expect(await stateOf(staleOpenId)).toEqual({
        status: GameSearchStatus.DONE,
        statusChangedAt: now,
      })
      expect(await stateOf(openId)).toEqual({
        status: GameSearchStatus.OPEN,
        statusChangedAt: minutesBefore(now, 119),
      })
      expect(await stateOf(reopenedId)).toEqual({
        status: GameSearchStatus.OPEN,
        statusChangedAt: minutesBefore(now, 10),
      })
      expect(await stateOf(runningId)).toEqual({
        status: GameSearchStatus.RUNNING,
        statusChangedAt: minutesBefore(now, 5 * 60),
      })
      expect(await stateOf(staleRunningId)).toEqual({
        status: GameSearchStatus.DONE,
        statusChangedAt: now,
      })
      expect(await stateOf(doneId)).toEqual({
        status: GameSearchStatus.DONE,
        statusChangedAt: minutesBefore(now, 7 * 60),
      })
    })
  })

  describe('closeStale with milliseconds', () => {
    it('should return the closed searches although now has milliseconds the database drops', async () => {
      const now = new Date(nowInSeconds().getTime() + 789)
      const creator = await seedUser()
      const id = await seedSearch(creator.id, {
        statusChangedAt: secondsBefore(now, 3 * 60 * 60),
        createdAt: secondsBefore(now, 3 * 60 * 60),
      })

      const closed = await repository.closeStale(now)

      expect(closed.map((search) => search.id)).toContain(id)
    })
  })

  describe('closeStale members', () => {
    it('should list every player of a closed search, the creator first', async () => {
      const now = nowInSeconds()
      const creator = await seedUser()
      const player = await seedUser()
      const id = await seedSearch(
        creator.id,
        {
          gameName: 'Rocket League',
          statusChangedAt: secondsBefore(now, 3 * 60 * 60),
          createdAt: secondsBefore(now, 3 * 60 * 60),
        },
        [player.id],
      )

      const closed = await repository.closeStale(now)

      expect(closed.find((search) => search.id === id)).toEqual({
        id,
        game: 'Rocket League',
        userIds: [creator.id, player.id],
      })
    })
  })

  describe('remove', () => {
    it('should remove a search and its players', async () => {
      const creator = await seedUser()
      const player = await seedUser()
      const id = await seedSearch(creator.id, {}, [player.id])

      expect(await repository.remove(id)).toBe(true)

      expect(await repository.findSearch(id)).toBeNull()
      expect(await repository.findPlayerIds(id)).toEqual([])
    })

    it('should resolve false for a search that does not exist', async () => {
      expect(await repository.remove(999999)).toBe(false)
    })
  })

  describe('deleting a user', () => {
    it('should take a deleted player out of the search and remove the searches of a deleted creator', async () => {
      const creator = await seedUser()
      const player = await seedUser()
      const id = await seedSearch(creator.id, {}, [player.id])

      await usersRepository.deleteEntry(player.id)

      expect(await repository.findPlayerIds(id)).toEqual([creator.id])
      const [search] = await findOwnActive()
      expect(search.players).toEqual([
        { id: creator.id, displayName: creator.username },
      ])

      await usersRepository.deleteEntry(creator.id)

      expect(await repository.findSearch(id)).toBeNull()
      expect(await repository.findPlayerIds(id)).toEqual([])
      expect(await findOwnActive()).toEqual([])
    })
  })

  describe('at the same time', () => {
    // transactions on their own connections, the shared client has a single one
    let pool: Pool
    let poolDb: MySql2Database
    let poolRepository: GameSearchRepository

    // Waits until the transaction of the connection with this thread id waits for a lock. InnoDB refreshes the table
    // only when nobody read it for 0.1 s, so it is read more rarely than that.
    const waitForLockWait = async (threadId: number) => {
      const deadline = Date.now() + 3000
      while (Date.now() < deadline) {
        const [transactions] = await pool.query<RowDataPacket[]>(
          'SELECT trx_state FROM information_schema.INNODB_TRX WHERE trx_mysql_thread_id = ?',
          [threadId],
        )
        if (transactions[0]?.trx_state === 'LOCK WAIT') {
          return
        }
        await new Promise((resolve) => setTimeout(resolve, 200))
      }
      throw new Error(
        `The transaction of thread ${threadId} never waited for a lock`,
      )
    }

    beforeAll(async () => {
      pool = mysql.createPool({
        host: process.env.TEST_DB_HOST!,
        port: Number(process.env.TEST_DB_PORT),
        user: process.env.TEST_DB_USER!,
        password: process.env.TEST_DB_PASSWORD!,
        database: process.env.TEST_DB_NAME!,
        connectionLimit: 4,
      })
      // opens every connection up front, so the calls of a test start together instead of one after the other as
      // each connection finishes its handshake
      const connections = await Promise.all(
        Array.from({ length: 4 }, () => pool.getConnection()),
      )
      for (const connection of connections) {
        connection.release()
      }
      poolDb = drizzle({ client: pool })
      poolRepository = new GameSearchRepository(poolDb)
    })

    afterAll(async () => {
      await pool.end()
    })

    it('should take only one of two searches a user posts at once', async () => {
      const user = await seedUser()

      const results = await Promise.allSettled([
        poolRepository.create(user.id, newSearch, nowInSeconds()),
        poolRepository.create(user.id, newSearch, nowInSeconds()),
      ])

      const created = results.flatMap((result) =>
        result.status === 'fulfilled' ? [result.value.id] : [],
      )
      createdSearchIds.push(...created)
      expect(created).toHaveLength(1)
      expect(
        results.flatMap((result) =>
          result.status === 'rejected'
            ? [(result.reason as GameSearchError).code]
            : [],
        ),
      ).toEqual([ErrorCodes.gameSearchAlreadyCreated])
      const searches = await repository.findActive()
      expect(
        searches.filter((search) => search.creatorUserId === user.id),
      ).toHaveLength(1)
    })

    it('should take only as many of four users joining at once as there are free slots', async () => {
      const creator = await seedUser()
      const joiners = [
        await seedUser(),
        await seedUser(),
        await seedUser(),
        await seedUser(),
      ]
      const id = await seedSearch(creator.id, { maxPlayers: 3 })

      const results = await Promise.allSettled(
        joiners.map((joiner) =>
          poolRepository.join(id, joiner.id, nowInSeconds()),
        ),
      )

      expect(
        results.filter((result) => result.status === 'fulfilled'),
      ).toHaveLength(2)
      expect(
        results.flatMap((result) =>
          result.status === 'rejected'
            ? [(result.reason as GameSearchError).code]
            : [],
        ),
      ).toEqual([ErrorCodes.gameSearchFull, ErrorCodes.gameSearchFull])
      expect(await repository.findPlayerIds(id)).toHaveLength(3)
    })

    // The start holds the search's row while the join comes in. With the lock, the join waits for the row and then
    // finds the search running. Without it, the join would read the search open, wait only at its insert, and get in
    // after the start.
    it('should refuse a join that waited for the start of the search', async () => {
      const creator = await seedUser()
      const joiner = await seedUser()
      const id = await seedSearch(creator.id)
      // the join's own connection, so its thread can be watched
      const connection = await pool.getConnection()
      let joined: Promise<string> | undefined

      try {
        await poolDb.transaction(async (transaction) => {
          await transaction
            .select({ id: gameSearchTable.id })
            .from(gameSearchTable)
            .where(eq(gameSearchTable.id, id))
            .for('update')
            .execute()
          joined = new GameSearchRepository(drizzle({ client: connection }))
            .join(id, joiner.id, nowInSeconds())
            .then(
              () => 'joined',
              (reason: unknown) => (reason as GameSearchError).code,
            )
          await waitForLockWait(connection.threadId)
          await transaction
            .update(gameSearchTable)
            .set({
              status: GameSearchStatus.RUNNING,
              statusChangedAt: nowInSeconds(),
            })
            .where(eq(gameSearchTable.id, id))
            .execute()
        })

        expect(await joined).toBe(ErrorCodes.gameSearchNotOpen)
      } finally {
        // the join may still run when the test failed before the start ended
        await joined
        connection.release()
      }
      expect(await repository.findPlayerIds(id)).toEqual([creator.id])
    })

    // The race itself, without a fixed order; the test above proves the order
    it('should end with the search running and the joiner in it or refused when a join and the start come at once', async () => {
      for (let round = 0; round < 10; round++) {
        const creator = await seedUser()
        const joiner = await seedUser()
        const id = await seedSearch(creator.id)

        const [joined, started] = await Promise.allSettled([
          poolRepository.join(id, joiner.id, nowInSeconds()),
          poolRepository.updateStatus(
            id,
            creator.id,
            GameSearchStatus.RUNNING,
            nowInSeconds(),
          ),
        ])

        expect(started.status).toBe('fulfilled')
        expect((await repository.findSearch(id))?.status).toBe(
          GameSearchStatus.RUNNING,
        )
        const isPlayer = (await repository.findPlayerIds(id)).includes(
          joiner.id,
        )
        const outcome =
          joined.status === 'fulfilled'
            ? `joined, ${isPlayer ? 'a player' : 'no player'}`
            : `refused with ${(joined.reason as GameSearchError).code}, ${isPlayer ? 'a player' : 'no player'}`
        expect([
          'joined, a player',
          `refused with ${ErrorCodes.gameSearchNotOpen}, no player`,
        ]).toContain(outcome)
      }
    })

    // The reopen holds the search's row, as a status change does, while the closer comes in. The closer finds the search
    // stale, waits for the row and then finds it reopened. A closer that locked the search's status index record before
    // the row would hold the record the reopen has to change, and the two would deadlock.
    it('should leave a search that is reopened while the stale searches close', async () => {
      const now = nowInSeconds()
      const creator = await seedUser()
      const id = await seedSearch(creator.id, {
        status: GameSearchStatus.RUNNING,
        statusChangedAt: secondsBefore(now, 6 * 60 * 60 + 1),
      })
      // the closer's own connection, so its thread can be watched
      const connection = await pool.getConnection()
      let closing: Promise<ClosedGameSearch[]> | undefined

      try {
        await poolDb.transaction(
          async (transaction) => {
            await transaction
              .select({ id: gameSearchTable.id })
              .from(gameSearchTable)
              .where(eq(gameSearchTable.id, id))
              .for('update')
              .execute()
            closing = new GameSearchRepository(
              drizzle({ client: connection }),
            ).closeStale(now)
            await waitForLockWait(connection.threadId)
            await transaction
              .update(gameSearchTable)
              .set({ status: GameSearchStatus.OPEN, statusChangedAt: now })
              .where(eq(gameSearchTable.id, id))
              .execute()
          },
          { isolationLevel: 'read committed' },
        )

        // the members of the reopened search must not hear that it closed
        const closed = await closing
        expect(closed?.map((search) => search.id)).not.toContain(id)
      } finally {
        // the closer may still run when the test failed before the reopen ended
        await closing?.catch(() => undefined)
        connection.release()
      }
      const search = await repository.findSearch(id)
      expect({
        status: search?.status,
        statusChangedAt: search?.statusChangedAt,
      }).toEqual({ status: GameSearchStatus.OPEN, statusChangedAt: now })
    })
  })
})

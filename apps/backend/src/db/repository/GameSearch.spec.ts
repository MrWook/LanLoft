import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import mysql, { type Pool } from 'mysql2/promise'
import { drizzle } from 'drizzle-orm/mysql2'
import { eq } from 'drizzle-orm'
import GameSearchRepository from './GameSearch'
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

const minutesBefore = (date: Date, minutes: number) =>
  new Date(date.getTime() - minutes * 60 * 1000)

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
          { id: creator.id, username: creator.username },
          { id: secondPlayer.id, username: secondPlayer.username },
          { id: firstPlayer.id, username: firstPlayer.username },
        ],
      })
      expect(searches[0]).toMatchObject({
        gameName: 'Counter-Strike 2',
        gameEtiId: null,
        note: '',
        status: GameSearchStatus.OPEN,
        players: [{ id: firstPlayer.id, username: firstPlayer.username }],
      })
      expect(searches[2]).toMatchObject({
        status: GameSearchStatus.RUNNING,
        players: [{ id: secondPlayer.id, username: secondPlayer.username }],
      })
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
        { id: creator.id, username: creator.username },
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
    let poolRepository: GameSearchRepository

    beforeAll(() => {
      pool = mysql.createPool({
        host: process.env.TEST_DB_HOST!,
        port: Number(process.env.TEST_DB_PORT),
        user: process.env.TEST_DB_USER!,
        password: process.env.TEST_DB_PASSWORD!,
        database: process.env.TEST_DB_NAME!,
        connectionLimit: 4,
      })
      poolRepository = new GameSearchRepository(drizzle({ client: pool }))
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
  })
})

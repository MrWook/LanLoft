import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from 'vitest'
import { eq, inArray } from 'drizzle-orm'
import RestaurantsTestRepository from '~/tests/db/repositories/RestaurantsTest'
import getDrizzleClient, { DrizzleSetup } from '~/tests/setup/getDrizzleClient'
import UsersTestRepository from '~/tests/db/repositories/UsersTest'
import PermissionGroupsTestRepository from '~/tests/db/repositories/PermissionGroupsTest'
import foodRunsTable from '~/src/db/schema/foodRuns/foodRuns'
import foodRunMenuItemsTable from '~/src/db/schema/foodRuns/foodRunMenuItems'
import { FoodRunStatus } from '@repo/shared/src/api/general/foodRuns/foodRunTypes'
import RestaurantError from '~/src/services/restaurants/RestaurantError'
import { ErrorCodes } from '~/src/fastify/errors/customErrors'

const NOW = new Date('2026-12-01T12:00:00Z')
const PIZZA = { name: 'Pizza', price: 950 }
const COLA = { name: 'Cola', price: 300 }
const SALAD = { name: 'Salad', price: 800 }
// The update time every seeded restaurant has
const SEEDED = '2026-11-30T10:00:00.000Z'

describe('RestaurantRepository', () => {
  let drizzleSetup: DrizzleSetup
  let repository: RestaurantsTestRepository
  let users: UsersTestRepository
  let permissionGroupId: number
  let runIds: number[] = []
  let userIds: number[] = []

  beforeAll(async () => {
    drizzleSetup = await getDrizzleClient()
    repository = new RestaurantsTestRepository(drizzleSetup.db)
    users = new UsersTestRepository(drizzleSetup.db)
    permissionGroupId = (
      await new PermissionGroupsTestRepository(drizzleSetup.db).seedEntry()
    ).id
  })

  // A run with the dishes as they are now; a dish with a user was added by a participant
  const seedRun = async (
    menu: { name: string; price: number; addedByUserId?: number }[],
    restaurantId: number | null = null,
  ) => {
    const [{ insertId: id }] = await drizzleSetup.db
      .insert(foodRunsTable)
      .values({
        title: 'Pizza',
        description: '',
        restaurantId,
        deadline: NOW,
        status: FoodRunStatus.OPEN,
        createdAt: NOW,
      })
      .execute()
    runIds.push(id)
    if (menu.length > 0) {
      await drizzleSetup.db
        .insert(foodRunMenuItemsTable)
        .values(menu.map((dish) => ({ ...dish, foodRunId: id })))
        .execute()
    }
    return id
  }

  const seedUserId = async () => {
    const user = await users.seedEntry({ permissionGroupId })
    userIds.push(user.id)
    return user.id
  }

  const codeOf = async (promise: Promise<unknown>) => {
    const error = await promise.then(
      () => null,
      (reason: unknown) => reason,
    )
    expect(error).toBeInstanceOf(RestaurantError)
    return (error as RestaurantError).code
  }

  beforeEach(async () => {
    await repository.deleteAll()
  })

  afterEach(async () => {
    for (const id of runIds) {
      await drizzleSetup.db
        .delete(foodRunsTable)
        .where(eq(foodRunsTable.id, id))
        .execute()
    }
    runIds = []
    for (const id of userIds) {
      await users.deleteEntry(id)
    }
    userIds = []
  })

  afterAll(async () => {
    await drizzleSetup.stop()
  })

  describe('list', () => {
    it('should list the restaurants by name with their dishes', async () => {
      const zorbaId = await repository.seedEntry({
        name: 'Zorba',
        phone: '0123',
        menu: [COLA],
      })
      const romaId = await repository.seedEntry({
        name: 'Roma',
        menu: [PIZZA, SALAD],
      })

      const restaurants = await repository.list()

      expect(restaurants).toEqual([
        {
          id: romaId,
          name: 'Roma',
          phone: null,
          updatedAt: '2026-11-30T10:00:00.000Z',
          menu: [
            { id: expect.any(Number) as number, ...PIZZA },
            { id: expect.any(Number) as number, ...SALAD },
          ],
        },
        {
          id: zorbaId,
          name: 'Zorba',
          phone: '0123',
          updatedAt: '2026-11-30T10:00:00.000Z',
          menu: [{ id: expect.any(Number) as number, ...COLA }],
        },
      ])
    })

    it('should list nothing without restaurants', async () => {
      expect(await repository.list()).toEqual([])
    })
  })

  describe('replace', () => {
    it('should replace the dishes and keep exactly the new ones', async () => {
      const id = await repository.seedEntry({ menu: [PIZZA, COLA] })

      const isReplaced = await repository.replace(
        id,
        {
          name: 'Pizza Roma',
          phone: '0123',
          menu: [PIZZA, SALAD],
          loadedUpdatedAt: SEEDED,
        },
        NOW,
      )

      expect(isReplaced).toBe(true)
      expect(await repository.findMenu(id)).toEqual([PIZZA, SALAD])
    })

    it('should store the name, the phone and the time of the change', async () => {
      const id = await repository.seedEntry()

      await repository.replace(
        id,
        { name: 'Roma', phone: '0123', menu: [], loadedUpdatedAt: SEEDED },
        NOW,
      )

      expect(await repository.list()).toEqual([
        {
          id,
          name: 'Roma',
          phone: '0123',
          updatedAt: NOW.toISOString(),
          menu: [],
        },
      ])
    })

    it('should answer false for a restaurant that is gone', async () => {
      const id = await repository.seedEntry()
      await repository.remove(id)

      const isReplaced = await repository.replace(
        id,
        { name: 'Roma', phone: null, menu: [PIZZA], loadedUpdatedAt: SEEDED },
        NOW,
      )

      expect(isReplaced).toBe(false)
      expect(await repository.list()).toEqual([])
    })

    it('should refuse a name another restaurant has, whatever its case, and keep the dishes', async () => {
      await repository.seedEntry({ name: 'Pizza Roma' })
      const id = await repository.seedEntry({ name: 'Zorba', menu: [COLA] })

      const error = await repository
        .replace(
          id,
          {
            name: 'pizza roma',
            phone: null,
            menu: [PIZZA],
            loadedUpdatedAt: SEEDED,
          },
          NOW,
        )
        .then(
          () => null,
          (reason: unknown) => reason,
        )

      expect(error).toBeInstanceOf(RestaurantError)
      expect((error as RestaurantError).code).toBe(
        ErrorCodes.restaurantNameTaken,
      )
      expect(await repository.findMenu(id)).toEqual([COLA])
    })

    it('should let a restaurant change the case of its own name', async () => {
      const id = await repository.seedEntry({ name: 'pizza roma' })

      const isReplaced = await repository.replace(
        id,
        { name: 'Pizza Roma', phone: null, menu: [], loadedUpdatedAt: SEEDED },
        NOW,
      )

      expect(isReplaced).toBe(true)
      expect((await repository.list())[0].name).toBe('Pizza Roma')
    })

    it('should refuse a restaurant that changed since it was loaded and keep its dishes', async () => {
      const id = await repository.seedEntry({ menu: [COLA] })

      const code = await codeOf(
        repository.replace(
          id,
          {
            name: 'Roma',
            phone: null,
            menu: [PIZZA],
            loadedUpdatedAt: '2026-11-30T09:00:00.000Z',
          },
          NOW,
        ),
      )

      expect(code).toBe(ErrorCodes.restaurantChanged)
      expect(await repository.findMenu(id)).toEqual([COLA])
    })

    it('should tell two writes within one second apart', async () => {
      const id = await repository.seedEntry({ menu: [COLA] })
      const firstWrite = new Date('2026-12-01T12:00:00.200Z')
      await repository.replace(
        id,
        { name: 'Roma', phone: null, menu: [PIZZA], loadedUpdatedAt: SEEDED },
        firstWrite,
      )

      // A page loaded before the first write carries the second's start, not its stored time
      const code = await codeOf(
        repository.replace(
          id,
          {
            name: 'Zorba',
            phone: null,
            menu: [SALAD],
            loadedUpdatedAt: '2026-12-01T12:00:00.000Z',
          },
          new Date('2026-12-01T12:00:00.700Z'),
        ),
      )

      expect(code).toBe(ErrorCodes.restaurantChanged)
      expect((await repository.list())[0].updatedAt).toBe(
        firstWrite.toISOString(),
      )
      expect(await repository.findMenu(id)).toEqual([PIZZA])
    })
  })

  describe('remove', () => {
    it('should remove the restaurant with its dishes', async () => {
      const id = await repository.seedEntry({ menu: [PIZZA] })

      expect(await repository.remove(id)).toBe(true)

      expect(await repository.list()).toEqual([])
      expect(await repository.findMenu(id)).toEqual([])
    })

    it('should answer false for a restaurant that is gone', async () => {
      const id = await repository.seedEntry()
      await repository.remove(id)

      expect(await repository.remove(id)).toBe(false)
    })

    it('should leave every food run that came from the restaurant without one', async () => {
      const id = await repository.seedEntry({ menu: [PIZZA] })
      const linkedRunIds: number[] = []
      for (const title of ['Pizza', 'Pizza again']) {
        const [{ insertId }] = await drizzleSetup.db
          .insert(foodRunsTable)
          .values({
            title,
            description: '',
            restaurantId: id,
            deadline: NOW,
            status: FoodRunStatus.OPEN,
            createdAt: NOW,
          })
          .execute()
        linkedRunIds.push(insertId)
      }

      expect(await repository.remove(id)).toBe(true)

      const runs = await drizzleSetup.db
        .select({ restaurantId: foodRunsTable.restaurantId })
        .from(foodRunsTable)
        .where(inArray(foodRunsTable.id, linkedRunIds))
        .execute()
      expect(runs).toEqual([{ restaurantId: null }, { restaurantId: null }])
      await drizzleSetup.db
        .delete(foodRunsTable)
        .where(inArray(foodRunsTable.id, linkedRunIds))
        .execute()
    })
  })
  describe('createFromRun', () => {
    it('should copy the dishes of the host and of a participant and link the run', async () => {
      const participantId = await seedUserId()
      const runId = await seedRun([
        PIZZA,
        { ...COLA, addedByUserId: participantId },
      ])

      const id = await repository.createFromRun(
        runId,
        { name: 'Roma', phone: '0123' },
        NOW,
      )

      expect(await repository.list()).toEqual([
        {
          id,
          name: 'Roma',
          phone: '0123',
          updatedAt: NOW.toISOString(),
          menu: [
            { id: expect.any(Number) as number, ...PIZZA },
            { id: expect.any(Number) as number, ...COLA },
          ],
        },
      ])
      const [run] = await drizzleSetup.db
        .select({ restaurantId: foodRunsTable.restaurantId })
        .from(foodRunsTable)
        .where(eq(foodRunsTable.id, runId))
        .execute()
      expect(run.restaurantId).toBe(id)
    })

    it('should refuse a run that has a restaurant already', async () => {
      const runId = await seedRun([PIZZA])
      await repository.createFromRun(runId, { name: 'Roma', phone: null }, NOW)

      const code = await codeOf(
        repository.createFromRun(runId, { name: 'Zorba', phone: null }, NOW),
      )

      expect(code).toBe(ErrorCodes.foodRunRestaurantLinked)
      expect((await repository.list()).map(({ name }) => name)).toEqual([
        'Roma',
      ])
    })

    it('should refuse a run without dishes', async () => {
      const runId = await seedRun([])

      const code = await codeOf(
        repository.createFromRun(runId, { name: 'Roma', phone: null }, NOW),
      )

      expect(code).toBe(ErrorCodes.restaurantMenuEmpty)
      expect(await repository.list()).toEqual([])
    })

    it('should refuse a name another restaurant has and leave the run unlinked', async () => {
      await repository.seedEntry({ name: 'Pizza Roma' })
      const runId = await seedRun([PIZZA])

      const code = await codeOf(
        repository.createFromRun(
          runId,
          { name: 'pizza roma', phone: null },
          NOW,
        ),
      )

      expect(code).toBe(ErrorCodes.restaurantNameTaken)
      const [run] = await drizzleSetup.db
        .select({ restaurantId: foodRunsTable.restaurantId })
        .from(foodRunsTable)
        .where(eq(foodRunsTable.id, runId))
        .execute()
      expect(run.restaurantId).toBeNull()
    })
  })

  describe('saveBackFromRun', () => {
    it('should replace the menu with the dishes of the run and store the time', async () => {
      const id = await repository.seedEntry({
        menu: [
          { name: 'A', price: 800 },
          { name: 'B', price: 900 },
        ],
      })
      const runId = await seedRun(
        [
          { name: 'A', price: 850 },
          { name: 'C', price: 700 },
        ],
        id,
      )

      await repository.saveBackFromRun(runId, SEEDED, NOW)

      expect(await repository.findMenu(id)).toEqual([
        { name: 'A', price: 850 },
        { name: 'C', price: 700 },
      ])
      expect((await repository.list())[0].updatedAt).toBe(NOW.toISOString())
    })

    it('should refuse a run without a restaurant', async () => {
      const runId = await seedRun([PIZZA])

      const code = await codeOf(repository.saveBackFromRun(runId, SEEDED, NOW))

      expect(code).toBe(ErrorCodes.foodRunRestaurantMissing)
    })

    it('should refuse a run without dishes and keep the menu of the restaurant', async () => {
      const id = await repository.seedEntry({ menu: [PIZZA] })
      const runId = await seedRun([], id)

      const code = await codeOf(repository.saveBackFromRun(runId, SEEDED, NOW))

      expect(code).toBe(ErrorCodes.restaurantMenuEmpty)
      expect(await repository.findMenu(id)).toEqual([PIZZA])
      expect((await repository.list())[0].updatedAt).toBe(SEEDED)
    })

    it('should refuse a menu that changed since the host loaded it', async () => {
      const id = await repository.seedEntry({ menu: [PIZZA] })
      const runId = await seedRun([COLA], id)

      const code = await codeOf(
        repository.saveBackFromRun(runId, '2026-11-30T09:00:00.000Z', NOW),
      )

      expect(code).toBe(ErrorCodes.restaurantChanged)
      expect(await repository.findMenu(id)).toEqual([PIZZA])
    })

    it('should refuse a run that is gone', async () => {
      const code = await codeOf(repository.saveBackFromRun(0, SEEDED, NOW))

      expect(code).toBe(ErrorCodes.notFound)
    })
  })
})

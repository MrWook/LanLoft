import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { eq } from 'drizzle-orm'
import RestaurantsTestRepository from '~/tests/db/repositories/RestaurantsTest'
import getDrizzleClient, { DrizzleSetup } from '~/tests/setup/getDrizzleClient'
import foodRunsTable from '~/src/db/schema/foodRuns/foodRuns'
import { FoodRunStatus } from '@repo/shared/src/api/general/foodRuns/foodRunTypes'
import RestaurantError from '~/src/services/restaurants/RestaurantError'
import { ErrorCodes } from '~/src/fastify/errors/customErrors'

const NOW = new Date('2026-12-01T12:00:00Z')
const PIZZA = { name: 'Pizza', price: 950 }
const COLA = { name: 'Cola', price: 300 }
const SALAD = { name: 'Salad', price: 800 }

describe('RestaurantRepository', () => {
  let drizzleSetup: DrizzleSetup
  let repository: RestaurantsTestRepository

  beforeAll(async () => {
    drizzleSetup = await getDrizzleClient()
    repository = new RestaurantsTestRepository(drizzleSetup.db)
  })

  beforeEach(async () => {
    await repository.deleteAll()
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
            { id: expect.any(Number), ...PIZZA },
            { id: expect.any(Number), ...SALAD },
          ],
        },
        {
          id: zorbaId,
          name: 'Zorba',
          phone: '0123',
          updatedAt: '2026-11-30T10:00:00.000Z',
          menu: [{ id: expect.any(Number), ...COLA }],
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
        { name: 'Pizza Roma', phone: '0123', menu: [PIZZA, SALAD] },
        NOW,
      )

      expect(isReplaced).toBe(true)
      expect(await repository.findMenu(id)).toEqual([PIZZA, SALAD])
    })

    it('should store the name, the phone and the time of the change', async () => {
      const id = await repository.seedEntry()

      await repository.replace(
        id,
        { name: 'Roma', phone: '0123', menu: [] },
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
        { name: 'Roma', phone: null, menu: [PIZZA] },
        NOW,
      )

      expect(isReplaced).toBe(false)
      expect(await repository.list()).toEqual([])
    })

    it('should refuse a name another restaurant has, whatever its case, and keep the dishes', async () => {
      await repository.seedEntry({ name: 'Pizza Roma' })
      const id = await repository.seedEntry({ name: 'Zorba', menu: [COLA] })

      const error = await repository
        .replace(id, { name: 'pizza roma', phone: null, menu: [PIZZA] }, NOW)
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
        { name: 'Pizza Roma', phone: null, menu: [] },
        NOW,
      )

      expect(isReplaced).toBe(true)
      expect((await repository.list())[0].name).toBe('Pizza Roma')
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

    it('should leave a food run that came from the restaurant without one', async () => {
      const id = await repository.seedEntry({ menu: [PIZZA] })
      const [{ insertId: runId }] = await drizzleSetup.db
        .insert(foodRunsTable)
        .values({
          title: 'Pizza',
          description: '',
          restaurantId: id,
          deadline: NOW,
          status: FoodRunStatus.OPEN,
          createdAt: NOW,
        })
        .execute()

      await repository.remove(id)

      const [run] = await drizzleSetup.db
        .select({ restaurantId: foodRunsTable.restaurantId })
        .from(foodRunsTable)
        .where(eq(foodRunsTable.id, runId))
        .execute()
      expect(run).toEqual({ restaurantId: null })
      await drizzleSetup.db
        .delete(foodRunsTable)
        .where(eq(foodRunsTable.id, runId))
        .execute()
    })
  })
})

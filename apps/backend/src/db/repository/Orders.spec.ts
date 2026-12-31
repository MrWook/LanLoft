import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import mysql, { type Pool } from 'mysql2/promise'
import { drizzle } from 'drizzle-orm/mysql2'
import { eq } from 'drizzle-orm'
import { randomUUID } from 'node:crypto'
import OrdersRepository from './Orders'
import OrdersTestRepository from '~/tests/db/repositories/OrdersTest'
import OrderCatalogTestRepository from '~/tests/db/repositories/OrderCatalogTest'
import UsersTestRepository from '~/tests/db/repositories/UsersTest'
import PermissionGroupsTestRepository from '~/tests/db/repositories/PermissionGroupsTest'
import getDrizzleClient, { DrizzleSetup } from '~/tests/setup/getDrizzleClient'
import ordersTable, { OrdersTableNew } from '~/src/db/schema/orders/orders'
import itemsTable, { ItemsTableNew } from '~/src/db/schema/orders/items'
import OrderError from '~/src/services/orders/OrderError'
import { ErrorCodes } from '~/src/fastify/errors/customErrors'
import {
  OrderLineKind,
  OrderStatus,
} from '@repo/shared/src/api/general/orders/orderTypes'
import type { RequestedOrderLine } from '@repo/shared/src/api/general/orders/placeOrder.schema'

// The columns are datetimes without fractions, so a time to compare with has whole seconds
const nowInSeconds = () => new Date(Math.floor(Date.now() / 1000) * 1000)

const secondsBefore = (date: Date, seconds: number) =>
  new Date(date.getTime() - seconds * 1000)

const item = (id: number, quantity: number): RequestedOrderLine => ({
  kind: OrderLineKind.ITEM,
  id,
  quantity,
})

const bundle = (id: number, quantity: number): RequestedOrderLine => ({
  kind: OrderLineKind.BUNDLE,
  id,
  quantity,
})

// The code of an OrderError, the message of anything else, so a failed expectation shows what went wrong
const reasonOf = (reason: unknown) =>
  reason instanceof OrderError ? reason.code : String(reason)

describe('OrdersRepository', () => {
  let drizzleSetup: DrizzleSetup
  let repository: OrdersTestRepository
  let catalog: OrderCatalogTestRepository
  let usersRepository: UsersTestRepository
  let permissionGroupsRepository: PermissionGroupsTestRepository
  let permissionGroupId: number

  // The other spec files run in parallel on the same database, so every test works with the rows it created, under
  // names no other test uses, and removes them again: the orders before the bundles, the items and the payment methods
  // they use
  let orderIds: number[] = []
  let bundleIds: number[] = []
  let itemIds: number[] = []
  let paymentMethodIds: number[] = []
  let userIds: number[] = []

  const uniqueName = (prefix: string) => `${prefix} ${randomUUID()}`

  const seedUser = async () => {
    const user = await usersRepository.seedEntry({ permissionGroupId })
    userIds.push(user.id)
    return user
  }

  const seedItem = async (overrides?: Partial<ItemsTableNew>) => {
    const id = await catalog.seedItem(overrides)
    itemIds.push(id)
    return id
  }

  const seedBundle = async (
    ...args: Parameters<OrderCatalogTestRepository['seedBundle']>
  ) => {
    const id = await catalog.seedBundle(...args)
    bundleIds.push(id)
    return id
  }

  const seedPaymentMethod = async (
    ...args: Parameters<OrderCatalogTestRepository['seedPaymentMethod']>
  ) => {
    const id = await catalog.seedPaymentMethod(...args)
    paymentMethodIds.push(id)
    return id
  }

  // Keeps the id of an order that was placed, also of one a test expected to be refused
  const place = async (...args: Parameters<OrdersRepository['place']>) => {
    const result = await repository.place(...args)
    orderIds.push(result.id)
    return result
  }

  const updateItem = async (id: number, values: Partial<ItemsTableNew>) => {
    await drizzleSetup.db
      .update(itemsTable)
      .set(values)
      .where(eq(itemsTable.id, id))
      .execute()
  }

  const updateOrder = async (id: number, values: Partial<OrdersTableNew>) => {
    await drizzleSetup.db
      .update(ordersTable)
      .set(values)
      .where(eq(ordersTable.id, id))
      .execute()
  }

  const expectOrderError = async (
    promise: Promise<unknown>,
    code: ErrorCodes,
  ) => {
    const error = await promise.then(
      () => null,
      (reason: unknown) => reason,
    )
    expect(error).toBeInstanceOf(OrderError)
    expect((error as OrderError).code).toBe(code)
  }

  beforeAll(async () => {
    drizzleSetup = await getDrizzleClient()
    repository = new OrdersTestRepository(drizzleSetup.db)
    catalog = new OrderCatalogTestRepository(drizzleSetup.db)
    usersRepository = new UsersTestRepository(drizzleSetup.db)
    permissionGroupsRepository = new PermissionGroupsTestRepository(
      drizzleSetup.db,
    )
    permissionGroupId = (await permissionGroupsRepository.seedEntry()).id
  })

  afterEach(async () => {
    await repository.deleteOrders(orderIds)
    await catalog.deleteBundles(bundleIds)
    await catalog.deleteItems(itemIds)
    await catalog.deletePaymentMethods(paymentMethodIds)
    for (const id of userIds) {
      await usersRepository.deleteEntry(id)
    }
    orderIds = []
    bundleIds = []
    itemIds = []
    paymentMethodIds = []
    userIds = []
  })

  afterAll(async () => {
    await permissionGroupsRepository.deleteEntry(permissionGroupId)
    await drizzleSetup.stop()
  })

  describe('place', () => {
    it('should store an ordered, unlocked and unpaid order with its lines priced from the catalog', async () => {
      const now = nowInSeconds()
      const user = await seedUser()
      const paymentMethodName = uniqueName('Bar')
      const paymentMethodId = await seedPaymentMethod({
        name: paymentMethodName,
      })
      const colaName = uniqueName('Cola')
      const colaId = await seedItem({ name: colaName, price: 250, stock: 10 })
      const pizzaName = uniqueName('Pizza')
      const pizzaId = await seedItem({ name: pizzaName, price: 800 })
      const menuName = uniqueName('Menu')
      const menuId = await seedBundle(
        [
          { itemId: pizzaId, quantity: 1 },
          { itemId: colaId, quantity: 2 },
        ],
        { name: menuName, price: 1000 },
      )

      const { id } = await place(
        user.id,
        {
          paymentMethodId,
          note: 'ohne Zwiebeln',
          lines: [item(colaId, 2), bundle(menuId, 1)],
        },
        now,
      )

      expect(await repository.findOrder(id)).toEqual({
        id,
        userId: user.id,
        paymentMethodId,
        status: OrderStatus.ORDERED,
        isLocked: false,
        isPaid: false,
        note: 'ohne Zwiebeln',
        createdAt: now,
        statusChangedAt: now,
      })
      // A line names its item or its bundle, never both: the database has no check for it
      const colaLine = {
        itemId: colaId,
        itemGroupId: null,
        name: colaName,
        price: 250,
        quantity: 2,
        contents: null,
      }
      // the bundle's contents sorted by item name, as the shop shows them
      const menuLine = {
        itemId: null,
        itemGroupId: menuId,
        name: menuName,
        price: 1000,
        quantity: 1,
        contents: [
          { itemId: colaId, name: colaName, quantity: 2 },
          { itemId: pizzaId, name: pizzaName, quantity: 1 },
        ],
      }
      expect(await repository.findLines(id)).toEqual([
        { id: expect.any(Number), orderId: id, ...colaLine },
        { id: expect.any(Number), orderId: id, ...menuLine },
      ])
      expect(await repository.findByUser(user.id)).toEqual([
        {
          id,
          userId: user.id,
          username: user.username,
          status: OrderStatus.ORDERED,
          isLocked: false,
          isPaid: false,
          note: 'ohne Zwiebeln',
          paymentMethodId,
          paymentMethodName,
          total: 2 * 250 + 1000,
          createdAt: now.toISOString(),
          statusChangedAt: now.toISOString(),
          lines: [
            { id: expect.any(Number), kind: OrderLineKind.ITEM, ...colaLine },
            {
              id: expect.any(Number),
              kind: OrderLineKind.BUNDLE,
              ...menuLine,
            },
          ],
        },
      ])
    })

    it('should take the stock of the items and of the items of the bundles', async () => {
      const user = await seedUser()
      const paymentMethodId = await seedPaymentMethod()
      const colaId = await seedItem({ stock: 5 })
      const pizzaId = await seedItem({ stock: null })
      const menuId = await seedBundle([{ itemId: colaId, quantity: 2 }])

      await place(
        user.id,
        {
          paymentMethodId,
          note: '',
          lines: [item(colaId, 2), bundle(menuId, 1), item(pizzaId, 3)],
        },
        nowInSeconds(),
      )

      expect(await catalog.findItemStock(colaId)).toBe(1)
      expect(await catalog.findItemStock(pizzaId)).toBeNull()
    })

    it('should refuse an inactive item and change nothing', async () => {
      const user = await seedUser()
      const paymentMethodId = await seedPaymentMethod()
      const colaId = await seedItem({ stock: 5 })
      const chipsId = await seedItem({ stock: 5, isActive: false })

      await expectOrderError(
        place(
          user.id,
          {
            paymentMethodId,
            note: '',
            lines: [item(colaId, 1), item(chipsId, 1)],
          },
          nowInSeconds(),
        ),
        ErrorCodes.orderItemUnavailable,
      )

      expect(await repository.findByUser(user.id)).toEqual([])
      expect(await catalog.findItemStock(colaId)).toBe(5)
      expect(await catalog.findItemStock(chipsId)).toBe(5)
    })

    it('should refuse more than the stock, counting the items of the bundles, and change nothing', async () => {
      const user = await seedUser()
      const paymentMethodId = await seedPaymentMethod()
      const pizzaId = await seedItem({ stock: 5 })
      const colaId = await seedItem({ stock: 5 })
      const menuId = await seedBundle([{ itemId: colaId, quantity: 2 }])

      await expectOrderError(
        place(
          user.id,
          {
            paymentMethodId,
            note: '',
            lines: [item(pizzaId, 1), item(colaId, 4), bundle(menuId, 1)],
          },
          nowInSeconds(),
        ),
        ErrorCodes.orderOutOfStock,
      )

      expect(await repository.findByUser(user.id)).toEqual([])
      expect(await catalog.findItemStock(pizzaId)).toBe(5)
      expect(await catalog.findItemStock(colaId)).toBe(5)
    })

    it.each([
      [
        'an inactive payment method',
        () => seedPaymentMethod({ isActive: false }),
      ],
      [
        'a payment method that does not exist',
        async () => {
          const id = await catalog.seedPaymentMethod()
          await catalog.deletePaymentMethods([id])
          return id
        },
      ],
    ])('should refuse %s and change nothing', async (_name, paymentMethod) => {
      const user = await seedUser()
      const paymentMethodId = await paymentMethod()
      const colaId = await seedItem({ stock: 5 })

      await expectOrderError(
        place(
          user.id,
          { paymentMethodId, note: '', lines: [item(colaId, 1)] },
          nowInSeconds(),
        ),
        ErrorCodes.orderPaymentMethodUnavailable,
      )

      expect(await repository.findByUser(user.id)).toEqual([])
      expect(await catalog.findItemStock(colaId)).toBe(5)
    })
  })

  describe('findByUser', () => {
    it("should hold only the user's orders, newest first, with their payment method", async () => {
      const now = nowInSeconds()
      const user = await seedUser()
      const otherUser = await seedUser()
      const cashName = uniqueName('Bar')
      const cashId = await seedPaymentMethod({ name: cashName })
      const cardName = uniqueName('Karte')
      const cardId = await seedPaymentMethod({ name: cardName })
      const colaId = await seedItem()
      const order = (paymentMethodId: number) => ({
        paymentMethodId,
        note: '',
        lines: [item(colaId, 1)],
      })
      const older = await place(user.id, order(cashId), secondsBefore(now, 60))
      const newer = await place(user.id, order(cardId), now)
      await place(otherUser.id, order(cashId), now)

      const orders = await repository.findByUser(user.id)

      expect(
        orders.map(({ id, userId, paymentMethodId, paymentMethodName }) => ({
          id,
          userId,
          paymentMethodId,
          paymentMethodName,
        })),
      ).toEqual([
        {
          id: newer.id,
          userId: user.id,
          paymentMethodId: cardId,
          paymentMethodName: cardName,
        },
        {
          id: older.id,
          userId: user.id,
          paymentMethodId: cashId,
          paymentMethodName: cashName,
        },
      ])
    })

    // Review Focus 3: the lines are a snapshot of the moment of the order
    it('should keep the names, prices, total and bundle contents of the order after the catalog changed', async () => {
      const user = await seedUser()
      const paymentMethodId = await seedPaymentMethod()
      const colaName = uniqueName('Cola')
      const colaId = await seedItem({ name: colaName, price: 250 })
      const mateName = uniqueName('Mate')
      const mateId = await seedItem({ name: mateName, price: 300 })
      const menuName = uniqueName('Menu')
      const menuId = await seedBundle([{ itemId: colaId, quantity: 2 }], {
        name: menuName,
        price: 400,
      })
      const { id } = await place(
        user.id,
        {
          paymentMethodId,
          note: '',
          lines: [item(colaId, 1), bundle(menuId, 2), item(mateId, 1)],
        },
        nowInSeconds(),
      )

      await updateItem(colaId, { name: uniqueName('Cola Zero'), price: 999 })
      await catalog.deleteBundles([menuId])
      await catalog.deleteItems([mateId])

      const [order] = await repository.findByUser(user.id)
      expect(order.id).toBe(id)
      expect(order.total).toBe(250 + 2 * 400 + 300)
      expect(order.lines).toEqual([
        {
          id: expect.any(Number),
          kind: OrderLineKind.ITEM,
          itemId: colaId,
          itemGroupId: null,
          name: colaName,
          price: 250,
          quantity: 1,
          contents: null,
        },
        {
          id: expect.any(Number),
          kind: OrderLineKind.BUNDLE,
          itemId: null,
          itemGroupId: null,
          name: menuName,
          price: 400,
          quantity: 2,
          contents: [{ itemId: colaId, name: colaName, quantity: 2 }],
        },
        {
          id: expect.any(Number),
          kind: OrderLineKind.ITEM,
          itemId: null,
          itemGroupId: null,
          name: mateName,
          price: 300,
          quantity: 1,
          contents: null,
        },
      ])
    })
  })

  describe('cancel', () => {
    it('should cancel an open order and give the stock back to the items it was ordered with', async () => {
      const orderedAt = secondsBefore(nowInSeconds(), 60)
      const now = nowInSeconds()
      const user = await seedUser()
      const paymentMethodId = await seedPaymentMethod()
      const colaId = await seedItem({ stock: 10 })
      const mateId = await seedItem({ stock: 10 })
      const pizzaId = await seedItem({ stock: 10 })
      const chipsId = await seedItem({ stock: 10 })
      const menuId = await seedBundle([
        { itemId: colaId, quantity: 2 },
        { itemId: mateId, quantity: 1 },
      ])
      const { id } = await place(
        user.id,
        {
          paymentMethodId,
          note: '',
          lines: [
            item(colaId, 1),
            bundle(menuId, 2),
            item(mateId, 1),
            item(chipsId, 1),
          ],
        },
        orderedAt,
      )
      expect(await catalog.findItemStock(colaId)).toBe(5)
      expect(await catalog.findItemStock(mateId)).toBe(7)
      expect(await catalog.findItemStock(chipsId)).toBe(9)

      // the bundle holds a pizza now, the mate is deleted and the chips are unlimited
      await catalog.updateBundle(menuId, {
        name: uniqueName('Menu'),
        description: '',
        price: 400,
        isActive: true,
        contents: [{ itemId: pizzaId, quantity: 1 }],
      })
      await catalog.deleteItems([mateId])
      await updateItem(chipsId, { stock: null })

      await repository.cancel(id, user.id, now)

      expect(await repository.findOrder(id)).toMatchObject({
        status: OrderStatus.CANCELED,
        createdAt: orderedAt,
        statusChangedAt: now,
      })
      expect(await catalog.findItemStock(colaId)).toBe(10)
      expect(await catalog.findItemStock(pizzaId)).toBe(10)
      expect(await catalog.findItemStock(chipsId)).toBeNull()
    })

    describe('refusals', () => {
      // An open order of 2 colas, which leaves 3 of the 5 in stock
      const placeOpenOrder = async () => {
        const user = await seedUser()
        const paymentMethodId = await seedPaymentMethod()
        const colaId = await seedItem({ stock: 5 })
        const { id } = await place(
          user.id,
          { paymentMethodId, note: '', lines: [item(colaId, 2)] },
          nowInSeconds(),
        )
        return { id, user, colaId }
      }

      it('should refuse a locked order', async () => {
        const { id, user, colaId } = await placeOpenOrder()
        await updateOrder(id, { isLocked: true })

        await expectOrderError(
          repository.cancel(id, user.id, nowInSeconds()),
          ErrorCodes.orderNotCancelable,
        )

        expect((await repository.findOrder(id))?.status).toBe(
          OrderStatus.ORDERED,
        )
        expect(await catalog.findItemStock(colaId)).toBe(3)
      })

      it('should refuse a ready order', async () => {
        const { id, user, colaId } = await placeOpenOrder()
        await updateOrder(id, { status: OrderStatus.READY })

        await expectOrderError(
          repository.cancel(id, user.id, nowInSeconds()),
          ErrorCodes.orderNotCancelable,
        )

        expect((await repository.findOrder(id))?.status).toBe(OrderStatus.READY)
        expect(await catalog.findItemStock(colaId)).toBe(3)
      })

      it('should refuse a canceled order and give its stock back only once', async () => {
        const { id, user, colaId } = await placeOpenOrder()
        await repository.cancel(id, user.id, nowInSeconds())

        await expectOrderError(
          repository.cancel(id, user.id, nowInSeconds()),
          ErrorCodes.orderNotCancelable,
        )

        expect(await catalog.findItemStock(colaId)).toBe(5)
      })

      it("should refuse another user's order as not found", async () => {
        const { id, colaId } = await placeOpenOrder()
        const otherUser = await seedUser()

        await expectOrderError(
          repository.cancel(id, otherUser.id, nowInSeconds()),
          ErrorCodes.notFound,
        )

        expect((await repository.findOrder(id))?.status).toBe(
          OrderStatus.ORDERED,
        )
        expect(await catalog.findItemStock(colaId)).toBe(3)
      })

      it('should refuse an order that does not exist as not found', async () => {
        const user = await seedUser()

        await expectOrderError(
          repository.cancel(999999, user.id, nowInSeconds()),
          ErrorCodes.notFound,
        )
      })
    })
  })

  describe('users', () => {
    it('should keep the orders of a deleted user without the user', async () => {
      const user = await seedUser()
      const paymentMethodId = await seedPaymentMethod()
      const colaId = await seedItem()
      const { id } = await place(
        user.id,
        { paymentMethodId, note: '', lines: [item(colaId, 1)] },
        nowInSeconds(),
      )

      await usersRepository.deleteEntry(user.id)

      expect(await repository.findOrder(id)).toMatchObject({
        id,
        userId: null,
        status: OrderStatus.ORDERED,
      })
    })
  })

  describe('at once', () => {
    let pool: Pool
    let poolRepository: OrdersRepository

    beforeAll(async () => {
      pool = mysql.createPool({
        host: process.env.TEST_DB_HOST!,
        port: Number(process.env.TEST_DB_PORT),
        user: process.env.TEST_DB_USER!,
        password: process.env.TEST_DB_PASSWORD!,
        database: process.env.TEST_DB_NAME!,
        connectionLimit: 5,
      })
      // opens every connection up front, so the calls of a test start together instead of one after the other as
      // each connection finishes its handshake
      const connections = await Promise.all(
        Array.from({ length: 5 }, () => pool.getConnection()),
      )
      for (const connection of connections) {
        connection.release()
      }
      poolRepository = new OrdersRepository(drizzle({ client: pool }))
    })

    afterAll(async () => {
      await pool.end()
    })

    // Review Focus 1: the last bottles. Which of the orders win depends on the timing, how many win doesn't.
    it('should place only as many of five orders at once as there is stock', async () => {
      const paymentMethodId = await seedPaymentMethod()
      const colaId = await seedItem({ stock: 3 })
      const users = await Promise.all(Array.from({ length: 5 }, seedUser))

      const results = await Promise.allSettled(
        users.map((user) =>
          poolRepository.place(
            user.id,
            { paymentMethodId, note: '', lines: [item(colaId, 1)] },
            nowInSeconds(),
          ),
        ),
      )

      const placed = results.flatMap((result) =>
        result.status === 'fulfilled' ? [result.value.id] : [],
      )
      orderIds.push(...placed)
      expect(placed).toHaveLength(3)
      expect(
        results.flatMap((result) =>
          result.status === 'rejected' ? [reasonOf(result.reason)] : [],
        ),
      ).toEqual([ErrorCodes.orderOutOfStock, ErrorCodes.orderOutOfStock])
      expect(await catalog.findItemStock(colaId)).toBe(0)
    })

    // Both lock the items in ascending id, whatever the order of the lines, so neither waits for the other in a circle
    it('should place two orders of the same items in reverse order at once without a deadlock', async () => {
      const paymentMethodId = await seedPaymentMethod()
      const firstId = await seedItem({ stock: 100 })
      const secondId = await seedItem({ stock: 100 })
      const user = await seedUser()
      const otherUser = await seedUser()

      for (let round = 0; round < 10; round++) {
        const results = await Promise.allSettled([
          poolRepository.place(
            user.id,
            {
              paymentMethodId,
              note: '',
              lines: [item(firstId, 1), item(secondId, 1)],
            },
            nowInSeconds(),
          ),
          poolRepository.place(
            otherUser.id,
            {
              paymentMethodId,
              note: '',
              lines: [item(secondId, 1), item(firstId, 1)],
            },
            nowInSeconds(),
          ),
        ])

        orderIds.push(
          ...results.flatMap((result) =>
            result.status === 'fulfilled' ? [result.value.id] : [],
          ),
        )
        expect(
          results.map((result) =>
            result.status === 'fulfilled' ? 'placed' : reasonOf(result.reason),
          ),
        ).toEqual(['placed', 'placed'])
      }

      expect(await catalog.findItemStock(firstId)).toBe(80)
      expect(await catalog.findItemStock(secondId)).toBe(80)
    })
  })
})

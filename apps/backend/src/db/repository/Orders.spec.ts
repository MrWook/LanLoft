import { UserStatus } from '@repo/shared/src/api/typeList.schema'
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from 'vitest'
import mysql, { type Pool } from 'mysql2/promise'
import { drizzle, type MySql2Database } from 'drizzle-orm/mysql2'
import { eq } from 'drizzle-orm'
import { randomUUID } from 'node:crypto'
import OrdersRepository from './Orders'
import BalanceRepository from './Balance'
import OrdersTestRepository from '~/tests/db/repositories/OrdersTest'
import BalanceTestRepository from '~/tests/db/repositories/BalanceTest'
import OrderCatalogTestRepository from '~/tests/db/repositories/OrderCatalogTest'
import FoodRunsTestRepository from '~/tests/db/repositories/FoodRunsTest'
import UsersTestRepository from '~/tests/db/repositories/UsersTest'
import PermissionGroupsTestRepository from '~/tests/db/repositories/PermissionGroupsTest'
import DiscountsTestRepository from '~/tests/db/repositories/DiscountsTest'
import {
  DiscountKind,
  DiscountTargetKind,
} from '@repo/shared/src/api/admin/orders/discounts.schema'
import getDrizzleClient, { DrizzleSetup } from '~/tests/setup/getDrizzleClient'
import createIsolatedDatabase, {
  ISOLATED_DATABASE_TIMEOUT,
  type IsolatedDatabase,
} from '~/tests/setup/createIsolatedDatabase'
import ordersTable, { OrdersTableNew } from '~/src/db/schema/orders/orders'
import itemsTable, { ItemsTableNew } from '~/src/db/schema/orders/items'
import paymentMethodsTable, {
  PaymentMethodsTableNew,
} from '~/src/db/schema/orders/paymentMethods'
import balanceTransactionsTable from '~/src/db/schema/orders/balanceTransactions'
import usersTable from '~/src/db/schema/users'
import OrderError from '~/src/services/orders/OrderError'
import { ErrorCodes } from '~/src/fastify/errors/customErrors'
import {
  BalanceTransactionKind,
  OrderLineKind,
  OrderScope,
  OrderStatus,
  PaymentMethodKind,
  ORDER_STOCK_MAX,
} from '@repo/shared/src/api/general/orders/orderTypes'
import {
  expectedPriceKey,
  type RequestedOrderLine,
} from '@repo/shared/src/api/general/orders/placeOrder.schema'
import {
  ADMIN_ORDERS_PAGE_SIZE,
  type AdminOrderEntry,
} from '@repo/shared/src/api/admin/orders/adminOrders.schema'
import { FoodRunPayment } from '@repo/shared/src/api/general/foodRuns/foodRunTypes'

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

// What a call at once came to: the value it resolved, or why it was refused
const outcomeOf = (result: PromiseSettledResult<unknown>) =>
  result.status === 'fulfilled'
    ? { value: result.value }
    : { refused: reasonOf(result.reason) }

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

describe('OrdersRepository', () => {
  let drizzleSetup: DrizzleSetup
  let repository: OrdersTestRepository
  let catalog: OrderCatalogTestRepository
  let balances: BalanceTestRepository
  let usersRepository: UsersTestRepository
  let permissionGroupsRepository: PermissionGroupsTestRepository
  let permissionGroupId: number
  // the counter's user, who books the refunds of rejected and deleted orders and the counter's sales
  let staff: { id: number }

  // The other spec files run in parallel on the same database, so every test works with the rows it created, under
  // names no other test uses, and removes them again: the balance transactions first, then the orders before the
  // bundles, the items and the payment methods they use. The transactions of a user that a test deleted outlive it, so
  // those are removed by id.
  let orderIds: number[] = []
  let bundleIds: number[] = []
  let itemIds: number[] = []
  let paymentMethodIds: number[] = []
  let userIds: number[] = []
  let transactionIds: number[] = []
  let discountIds: number[] = []
  let discounts: DiscountsTestRepository

  const uniqueName = (prefix: string) => `${prefix} ${randomUUID()}`

  // A card uid no other test uses
  const uniqueCardUid = () => randomUUID().replaceAll('-', '').toUpperCase()

  const seedUser = async () => {
    const user = await usersRepository.seedEntry({ permissionGroupId })
    userIds.push(user.id)
    return user
  }

  // Deletes the user as the admin does, keeping the ids of the transactions that stay without it
  const deleteUser = async (id: number) => {
    const transactions = await balances.findTransactionsOf(id)
    transactionIds.push(...transactions.map((transaction) => transaction.id))
    await usersRepository.deleteEntry(id)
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

  // A discount that runs from an hour ago to an hour from now, 20 percent off unless the overrides say otherwise
  const seedDiscount = async (
    overrides: Parameters<DiscountsTestRepository['seedEntry']>[0] = {},
  ) => {
    const now = nowInSeconds()
    const id = await discounts.seedEntry({
      name: uniqueName('Happy Hour'),
      startsAt: secondsBefore(now, 3600),
      endsAt: secondsBefore(now, -3600),
      ...overrides,
    })
    discountIds.push(id)
    return id
  }

  // Keeps the id of an order that was placed, also of one a test expected to be refused
  const place = async (...args: Parameters<OrdersRepository['place']>) => {
    const result = await repository.place(...args)
    orderIds.push(result.id)
    return result
  }

  // Keeps the id of an order that was sold, also of one a test expected to be refused
  const sell = async (...args: Parameters<OrdersRepository['sell']>) => {
    const result = await repository.sell(...args)
    orderIds.push(result.id)
    return result
  }

  const updatePaymentMethod = async (
    id: number,
    values: Partial<PaymentMethodsTableNew>,
  ) => {
    await drizzleSetup.db
      .update(paymentMethodsTable)
      .set(values)
      .where(eq(paymentMethodsTable.id, id))
      .execute()
  }

  // The orders of the payment method, to show that a refused sale without a user stored none
  const ordersPaidWith = async (paymentMethodId: number) =>
    await drizzleSetup.db
      .select({ id: ordersTable.id })
      .from(ordersTable)
      .where(eq(ordersTable.paymentMethodId, paymentMethodId))
      .execute()

  // The transactions that belong to the order, whoever's they are
  const transactionsOfOrder = async (orderId: number) =>
    await drizzleSetup.db
      .select()
      .from(balanceTransactionsTable)
      .where(eq(balanceTransactionsTable.orderId, orderId))
      .execute()

  const refundsOf = async (userId: number) =>
    (await balances.findTransactionsOf(userId)).filter(
      (transaction) => transaction.kind === BalanceTransactionKind.REFUND,
    )

  // An open order of 2 colas for 600 paid from a balance of 1000, which leaves 400 on the balance and 3 of the 5 in
  // stock
  const placeBalanceOrder = async () => {
    const user = await seedUser()
    await balances.seedTransaction(user.id, 1000)
    const paymentMethodId = await seedPaymentMethod({
      kind: PaymentMethodKind.BALANCE,
    })
    const colaId = await seedItem({ price: 300, stock: 5 })
    const { id } = await place(
      user.id,
      { paymentMethodId, note: '', lines: [item(colaId, 2)] },
      nowInSeconds(),
    )
    return { id, user, colaId, paymentMethodId }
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

  // An open order of 2 colas, which leaves 3 of the 5 in stock
  const placeOpenOrder = async (createdAt = nowInSeconds()) => {
    const user = await seedUser()
    const paymentMethodId = await seedPaymentMethod()
    const colaId = await seedItem({ stock: 5 })
    const { id } = await place(
      user.id,
      { paymentMethodId, note: '', lines: [item(colaId, 2)] },
      createdAt,
    )
    return { id, user, colaId }
  }

  beforeAll(async () => {
    drizzleSetup = await getDrizzleClient()
    repository = new OrdersTestRepository(drizzleSetup.db)
    catalog = new OrderCatalogTestRepository(drizzleSetup.db)
    balances = new BalanceTestRepository(drizzleSetup.db)
    discounts = new DiscountsTestRepository(drizzleSetup.db)
    usersRepository = new UsersTestRepository(drizzleSetup.db)
    permissionGroupsRepository = new PermissionGroupsTestRepository(
      drizzleSetup.db,
    )
    permissionGroupId = (await permissionGroupsRepository.seedEntry()).id
    staff = await usersRepository.seedEntry({ permissionGroupId })
  })

  afterEach(async () => {
    await balances.deleteTransactionsOf(userIds)
    await balances.deleteTransactions(transactionIds)
    await repository.deleteOrders(orderIds)
    await catalog.deleteBundles(bundleIds)
    await catalog.deleteItems(itemIds)
    await catalog.deletePaymentMethods(paymentMethodIds)
    await balances.deleteCardsOf(userIds)
    for (const id of discountIds) {
      await discounts.remove(id)
    }
    for (const id of userIds) {
      await usersRepository.deleteEntry(id)
    }
    orderIds = []
    bundleIds = []
    itemIds = []
    paymentMethodIds = []
    userIds = []
    transactionIds = []
    discountIds = []
  })

  afterAll(async () => {
    await usersRepository.deleteEntry(staff.id)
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
        handedOutAt: null,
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
        {
          id: expect.any(Number) as number,
          orderId: id,
          ...colaLine,
          listPrice: 250,
          discountId: null,
        },
        {
          id: expect.any(Number) as number,
          orderId: id,
          ...menuLine,
          listPrice: 1000,
          discountId: null,
        },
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
            {
              id: expect.any(Number) as number,
              kind: OrderLineKind.ITEM,
              ...colaLine,
            },
            {
              id: expect.any(Number) as number,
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

    describe('discounts', () => {
      it('stores the list price and the price paid', async () => {
        const user = await seedUser()
        const paymentMethodId = await seedPaymentMethod()
        const colaId = await seedItem({ price: 250, stock: 10 })
        const pizzaId = await seedItem({ price: 800 })
        const menuId = await seedBundle([{ itemId: pizzaId, quantity: 1 }], {
          price: 1000,
        })
        const colaDiscountId = await seedDiscount({
          targets: [{ kind: DiscountTargetKind.ITEM, targetId: colaId }],
        })
        const menuDiscountId = await seedDiscount({
          kind: DiscountKind.FIXED_PRICE,
          value: 900,
          targets: [{ kind: DiscountTargetKind.ITEM_GROUP, targetId: menuId }],
        })

        const { id } = await place(
          user.id,
          {
            paymentMethodId,
            note: '',
            lines: [item(colaId, 2), bundle(menuId, 1), item(pizzaId, 1)],
            expectedPrices: {
              [expectedPriceKey(OrderLineKind.ITEM, colaId)]: 200,
              [expectedPriceKey(OrderLineKind.BUNDLE, menuId)]: 900,
              [expectedPriceKey(OrderLineKind.ITEM, pizzaId)]: 800,
            },
          },
          nowInSeconds(),
        )

        expect(
          (await repository.findLines(id)).map(
            ({ itemId, itemGroupId, price, listPrice, discountId }) => ({
              itemId,
              itemGroupId,
              price,
              listPrice,
              discountId,
            }),
          ),
        ).toEqual([
          {
            itemId: colaId,
            itemGroupId: null,
            price: 200,
            listPrice: 250,
            discountId: colaDiscountId,
          },
          {
            itemId: null,
            itemGroupId: menuId,
            price: 900,
            listPrice: 1000,
            discountId: menuDiscountId,
          },
          {
            itemId: pizzaId,
            itemGroupId: null,
            price: 800,
            listPrice: 800,
            discountId: null,
          },
        ])
      })

      it('charges the same for balance and cash', async () => {
        const now = nowInSeconds()
        const user = await seedUser()
        await balances.seedTransaction(user.id, 1000)
        const balanceMethodId = await seedPaymentMethod({
          kind: PaymentMethodKind.BALANCE,
        })
        const cashMethodId = await seedPaymentMethod()
        const colaId = await seedItem({ price: 300, stock: 10 })
        await seedDiscount({
          targets: [{ kind: DiscountTargetKind.ITEM, targetId: colaId }],
        })
        const expectedPrices = {
          [expectedPriceKey(OrderLineKind.ITEM, colaId)]: 240,
        }

        const fromBalance = await place(
          user.id,
          {
            paymentMethodId: balanceMethodId,
            note: '',
            lines: [item(colaId, 2)],
            expectedPrices,
          },
          now,
        )
        const inCash = await place(
          user.id,
          {
            paymentMethodId: cashMethodId,
            note: '',
            lines: [item(colaId, 2)],
            expectedPrices,
          },
          now,
        )

        const totals = (await repository.findByUser(user.id))
          .map(({ id, total }) => ({ id, total }))
          .sort((first, second) => first.id - second.id)
        expect(totals).toEqual([
          { id: fromBalance.id, total: 480 },
          { id: inCash.id, total: 480 },
        ])
        expect(await balances.balanceOf(user.id)).toBe(1000 - 480)
      })

      it('refuses an order with a changed price with 409 and changes nothing', async () => {
        const user = await seedUser()
        await balances.seedTransaction(user.id, 1000)
        const paymentMethodId = await seedPaymentMethod({
          kind: PaymentMethodKind.BALANCE,
        })
        const colaId = await seedItem({ price: 300, stock: 5 })
        await seedDiscount({
          targets: [{ kind: DiscountTargetKind.ITEM, targetId: colaId }],
        })

        // The shop still showed the list price, the discount started since
        await expectOrderError(
          place(
            user.id,
            {
              paymentMethodId,
              note: '',
              lines: [item(colaId, 2)],
              expectedPrices: {
                [expectedPriceKey(OrderLineKind.ITEM, colaId)]: 300,
              },
            },
            nowInSeconds(),
          ),
          ErrorCodes.orderPriceChanged,
        )

        expect(await repository.findByUser(user.id)).toEqual([])
        expect(await catalog.findItemStock(colaId)).toBe(5)
        expect(await balances.balanceOf(user.id)).toBe(1000)
      })
    })

    describe('from the balance', () => {
      it('should pay the order of a balance method from the balance and book the payment with the order', async () => {
        const now = nowInSeconds()
        const user = await seedUser()
        await balances.seedTransaction(user.id, 1000)
        const paymentMethodId = await seedPaymentMethod({
          kind: PaymentMethodKind.BALANCE,
        })
        const colaId = await seedItem({ price: 300, stock: 5 })

        const { id } = await place(
          user.id,
          { paymentMethodId, note: '', lines: [item(colaId, 2)] },
          now,
        )

        expect(await repository.findOrder(id)).toMatchObject({
          status: OrderStatus.ORDERED,
          isPaid: true,
        })
        expect(await balances.balanceOf(user.id)).toBe(400)
        expect(await balances.findTransactionsOf(user.id)).toEqual([
          expect.objectContaining({ kind: BalanceTransactionKind.TOP_UP }),
          {
            id: expect.any(Number) as number,
            userId: user.id,
            amount: -600,
            kind: BalanceTransactionKind.PAYMENT,
            orderId: id,
            createdByUserId: user.id,
            foodRunId: null,
            createdAt: now,
          },
        ])
        expect(await catalog.findItemStock(colaId)).toBe(3)
      })

      it('should book no payment for a free order of a balance method', async () => {
        const user = await seedUser()
        const paymentMethodId = await seedPaymentMethod({
          kind: PaymentMethodKind.BALANCE,
        })
        const waterId = await seedItem({ price: 0, stock: 5 })

        const { id } = await place(
          user.id,
          { paymentMethodId, note: '', lines: [item(waterId, 2)] },
          nowInSeconds(),
        )

        expect(await repository.findOrder(id)).toMatchObject({ isPaid: true })
        expect(await transactionsOfOrder(id)).toEqual([])
        expect(await balances.balanceOf(user.id)).toBe(0)
      })

      it('should refuse an order above the balance and change nothing', async () => {
        const user = await seedUser()
        await balances.seedTransaction(user.id, 1000)
        const paymentMethodId = await seedPaymentMethod({
          kind: PaymentMethodKind.BALANCE,
        })
        const colaId = await seedItem({ price: 550, stock: 5 })

        await expectOrderError(
          place(
            user.id,
            { paymentMethodId, note: '', lines: [item(colaId, 2)] },
            nowInSeconds(),
          ),
          ErrorCodes.orderBalanceInsufficient,
        )

        expect(await repository.findByUser(user.id)).toEqual([])
        expect(await catalog.findItemStock(colaId)).toBe(5)
        expect(await balances.balanceOf(user.id)).toBe(1000)
        expect(await balances.findTransactionsOf(user.id)).toHaveLength(1)
      })
    })
  })

  describe('the minimum stock', () => {
    const restockAlertedAtOf = async (itemId: number) => {
      const [row] = await drizzleSetup.db
        .select({ restockAlertedAt: itemsTable.restockAlertedAt })
        .from(itemsTable)
        .where(eq(itemsTable.id, itemId))
        .execute()
      return row.restockAlertedAt
    }

    const placeFor = async (
      userId: number,
      paymentMethodId: number,
      lines: RequestedOrderLine[],
    ) =>
      await place(userId, { paymentMethodId, note: '', lines }, nowInSeconds())

    it('should list an item that falls below its minimum once and flag it', async () => {
      const user = await seedUser()
      const paymentMethodId = await seedPaymentMethod()
      const name = uniqueName('Cola')
      const colaId = await seedItem({ name, stock: 12, minStock: 10 })

      const first = await placeFor(user.id, paymentMethodId, [item(colaId, 3)])
      expect(first.lowStock).toEqual([{ id: colaId, name, stock: 9 }])
      expect(await restockAlertedAtOf(colaId)).toBeInstanceOf(Date)

      const second = await placeFor(user.id, paymentMethodId, [item(colaId, 1)])
      expect(second.lowStock).toEqual([])
    })

    it('should not alert again after a cancel and a new order', async () => {
      const user = await seedUser()
      const paymentMethodId = await seedPaymentMethod()
      const colaId = await seedItem({ stock: 12, minStock: 10 })
      const first = await placeFor(user.id, paymentMethodId, [item(colaId, 3)])

      await repository.cancel(first.id, user.id, nowInSeconds())
      const again = await placeFor(user.id, paymentMethodId, [item(colaId, 3)])

      expect(again.lowStock).toEqual([])
      expect(await restockAlertedAtOf(colaId)).toBeInstanceOf(Date)
    })

    it('should not alert an item at its minimum, without a minimum or unlimited', async () => {
      const user = await seedUser()
      const paymentMethodId = await seedPaymentMethod()
      const atMinimum = await seedItem({ stock: 12, minStock: 10 })
      const withoutMinimum = await seedItem({ stock: 12 })
      const unlimited = await seedItem({ stock: null, minStock: 10 })

      const { lowStock } = await placeFor(user.id, paymentMethodId, [
        item(atMinimum, 2),
        item(withoutMinimum, 11),
        item(unlimited, 5),
      ])

      expect(lowStock).toEqual([])
      expect(await restockAlertedAtOf(atMinimum)).toBeNull()
      expect(await restockAlertedAtOf(withoutMinimum)).toBeNull()
      expect(await restockAlertedAtOf(unlimited)).toBeNull()
    })

    it('should alert the item a bundle holds', async () => {
      const user = await seedUser()
      const paymentMethodId = await seedPaymentMethod()
      const name = uniqueName('Cola')
      const colaId = await seedItem({ name, stock: 12, minStock: 10 })
      const menuId = await seedBundle([{ itemId: colaId, quantity: 3 }])

      const { lowStock } = await placeFor(user.id, paymentMethodId, [
        bundle(menuId, 1),
      ])

      expect(lowStock).toEqual([{ id: colaId, name, stock: 9 }])
    })

    it('should list a sale alike', async () => {
      const paymentMethodId = await seedPaymentMethod()
      const name = uniqueName('Cola')
      const colaId = await seedItem({ name, stock: 12, minStock: 10 })

      const first = await sell(
        staff.id,
        { paymentMethodId, lines: [item(colaId, 3)] },
        nowInSeconds(),
      )
      const second = await sell(
        staff.id,
        { paymentMethodId, lines: [item(colaId, 1)] },
        nowInSeconds(),
      )

      expect(first.lowStock).toEqual([{ id: colaId, name, stock: 9 }])
      expect(second.lowStock).toEqual([])
    })
    it('should list an item again when it is bought back to the minimum and then falls below it', async () => {
      const user = await seedUser()
      const paymentMethodId = await seedPaymentMethod()
      const name = uniqueName('Cola')
      const colaId = await seedItem({ name, stock: 12, minStock: 10 })
      await placeFor(user.id, paymentMethodId, [item(colaId, 3)])

      expect(await catalog.restock(colaId, 1)).toBe(10)
      expect(await restockAlertedAtOf(colaId)).toBeNull()
      const again = await placeFor(user.id, paymentMethodId, [item(colaId, 1)])

      expect(again.lowStock).toEqual([{ id: colaId, name, stock: 9 }])
      expect(await restockAlertedAtOf(colaId)).toBeInstanceOf(Date)
    })
  })

  describe('findSoldSince', () => {
    it('should count a direct line and a bundle contents, not the orders before the date, canceled or rejected ones', async () => {
      const user = await seedUser()
      const paymentMethodId = await seedPaymentMethod()
      const colaId = await seedItem({ stock: 100 })
      const pizzaId = await seedItem({ stock: 100 })
      const menuId = await seedBundle([
        { itemId: colaId, quantity: 2 },
        { itemId: pizzaId, quantity: 1 },
      ])
      const now = nowInSeconds()
      const since = secondsBefore(now, 3600)
      const order = async (
        lines: RequestedOrderLine[],
        values: Partial<OrdersTableNew> = { status: OrderStatus.ORDERED },
      ) => {
        const { id } = await place(
          user.id,
          { paymentMethodId, note: '', lines },
          now,
        )
        await updateOrder(id, values)
      }
      await order([item(colaId, 3)])
      await order([bundle(menuId, 2)], { status: OrderStatus.DONE })
      await order([item(colaId, 7)], { createdAt: secondsBefore(since, 60) })
      await order([item(colaId, 11)], { status: OrderStatus.CANCELED })
      await order([item(pizzaId, 13)], { status: OrderStatus.REJECTED })

      const sold = await repository.findSoldSince([colaId, pizzaId], since)

      expect(sold).toEqual(
        new Map([
          [colaId, 7],
          [pizzaId, 2],
        ]),
      )
    })

    it('should resolve an empty map without items', async () => {
      expect(await repository.findSoldSince([], new Date())).toEqual(new Map())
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
          id: expect.any(Number) as number,
          kind: OrderLineKind.ITEM,
          itemId: colaId,
          itemGroupId: null,
          name: colaName,
          price: 250,
          quantity: 1,
          contents: null,
        },
        {
          id: expect.any(Number) as number,
          kind: OrderLineKind.BUNDLE,
          itemId: null,
          itemGroupId: null,
          name: menuName,
          price: 400,
          quantity: 2,
          contents: [{ itemId: colaId, name: colaName, quantity: 2 }],
        },
        {
          id: expect.any(Number) as number,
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

    it('should give the stock back no higher than the maximum stock', async () => {
      const user = await seedUser()
      const paymentMethodId = await seedPaymentMethod()
      const colaId = await seedItem({ stock: 10 })
      const { id } = await place(
        user.id,
        { paymentMethodId, note: '', lines: [item(colaId, 3)] },
        secondsBefore(nowInSeconds(), 60),
      )
      // restocked up to the cap while the order was open
      await updateItem(colaId, { stock: ORDER_STOCK_MAX - 1 })

      await repository.cancel(id, user.id, nowInSeconds())

      expect(await catalog.findItemStock(colaId)).toBe(ORDER_STOCK_MAX)
    })

    describe('refusals', () => {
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

    describe('from the balance', () => {
      it('should refund the payment once and clear paid', async () => {
        const now = nowInSeconds()
        const { id, user, colaId } = await placeBalanceOrder()

        expect(await repository.cancel(id, user.id, now)).toMatchObject({
          orderId: id,
          userId: user.id,
          total: 600,
          refund: {
            status: 'refunded',
            amount: 600,
            balance: { from: 400, to: 1000 },
          },
          cashToHandBack: 0,
        })
        await expectOrderError(
          repository.cancel(id, user.id, nowInSeconds()),
          ErrorCodes.orderNotCancelable,
        )

        expect(await repository.findOrder(id)).toMatchObject({
          status: OrderStatus.CANCELED,
          isPaid: false,
        })
        expect(await refundsOf(user.id)).toEqual([
          {
            id: expect.any(Number) as number,
            userId: user.id,
            amount: 600,
            kind: BalanceTransactionKind.REFUND,
            orderId: id,
            createdByUserId: user.id,
            foodRunId: null,
            createdAt: now,
          },
        ])
        expect(await balances.balanceOf(user.id)).toBe(1000)
        expect(await catalog.findItemStock(colaId)).toBe(5)
      })

      // the counter hands cash back by hand, and clears the flag with it
      it('should book nothing, owe the cash and leave the paid flag for the order of a manual method', async () => {
        const { id, user } = await placeOpenOrder()
        await balances.seedTransaction(user.id, 1000)
        await repository.setPaid(id, true)

        const money = await repository.cancel(id, user.id, nowInSeconds())

        // the counter is not there to hand the cash back, so the flag tells it the cash is owed
        expect(money).toMatchObject({
          refund: { status: 'none' },
          cashToHandBack: 500,
        })
        expect(await repository.findOrder(id)).toMatchObject({
          status: OrderStatus.CANCELED,
          isPaid: true,
        })
        expect(await balances.findTransactionsOf(user.id)).toHaveLength(1)
        expect(await balances.balanceOf(user.id)).toBe(1000)
      })
    })
  })

  describe('findPage', () => {
    // Every page of the scope, one after the other: the scope lists every order in the database
    const allPages = async (scope: OrderScope, status?: OrderStatus) => {
      const orders: AdminOrderEntry[] = []
      for (let page = 1; ; page++) {
        const result = await repository.findPage(scope, status, page)
        orders.push(...result.orders)
        if (page * ADMIN_ORDERS_PAGE_SIZE >= result.total) {
          return orders
        }
      }
    }

    // The given orders that the scope lists, in its order
    const listed = async (
      scope: OrderScope,
      ids: number[],
      onlyStatus?: OrderStatus,
    ) =>
      (await allPages(scope, onlyStatus))
        .filter((order) => ids.includes(order.id))
        .map(({ id, status }) => ({ id, status }))

    const placeAt = async (createdAt: Date) => {
      const user = await seedUser()
      const paymentMethodId = await seedPaymentMethod()
      const colaId = await seedItem()
      return await place(
        user.id,
        { paymentMethodId, note: '', lines: [item(colaId, 1)] },
        createdAt,
      )
    }

    it('should list the ordered and ready orders as open, oldest first', async () => {
      const now = nowInSeconds()
      const done = await placeAt(secondsBefore(now, 180))
      const ready = await placeAt(secondsBefore(now, 120))
      const first = await placeAt(secondsBefore(now, 60))
      const second = await placeAt(secondsBefore(now, 60))
      await updateOrder(done.id, { status: OrderStatus.DONE })
      await updateOrder(ready.id, { status: OrderStatus.READY })

      expect(
        await listed(OrderScope.OPEN, [done.id, ready.id, first.id, second.id]),
      ).toEqual([
        { id: ready.id, status: OrderStatus.READY },
        { id: first.id, status: OrderStatus.ORDERED },
        { id: second.id, status: OrderStatus.ORDERED },
      ])
    })

    it('should list the done, rejected and canceled orders as closed, newest status change first', async () => {
      const now = nowInSeconds()
      const ordered = await placeAt(secondsBefore(now, 300))
      const done = await placeAt(secondsBefore(now, 300))
      const rejected = await placeAt(secondsBefore(now, 300))
      const canceled = await placeAt(secondsBefore(now, 300))
      const canceledToo = await placeAt(secondsBefore(now, 300))
      await updateOrder(done.id, {
        status: OrderStatus.DONE,
        statusChangedAt: now,
      })
      await updateOrder(rejected.id, {
        status: OrderStatus.REJECTED,
        statusChangedAt: secondsBefore(now, 120),
      })
      await updateOrder(canceled.id, {
        status: OrderStatus.CANCELED,
        statusChangedAt: secondsBefore(now, 60),
      })
      await updateOrder(canceledToo.id, {
        status: OrderStatus.CANCELED,
        statusChangedAt: secondsBefore(now, 60),
      })

      expect(
        await listed(OrderScope.CLOSED, [
          ordered.id,
          done.id,
          rejected.id,
          canceled.id,
          canceledToo.id,
        ]),
      ).toEqual([
        { id: done.id, status: OrderStatus.DONE },
        { id: canceledToo.id, status: OrderStatus.CANCELED },
        { id: canceled.id, status: OrderStatus.CANCELED },
        { id: rejected.id, status: OrderStatus.REJECTED },
      ])
    })

    it('should narrow the scope to the status asked for', async () => {
      const now = nowInSeconds()
      const ready = await placeAt(secondsBefore(now, 120))
      const ordered = await placeAt(secondsBefore(now, 60))
      await updateOrder(ready.id, { status: OrderStatus.READY })

      expect(
        await listed(
          OrderScope.OPEN,
          [ready.id, ordered.id],
          OrderStatus.READY,
        ),
      ).toEqual([{ id: ready.id, status: OrderStatus.READY }])
    })

    it('should tell when each order was handed out and what it has charged on the balance', async () => {
      const now = nowInSeconds()
      const charged = await placeBalanceOrder()
      const refunded = await placeBalanceOrder()
      const { id: cash } = await placeOpenOrder()
      await repository.updateStatus(charged.id, OrderStatus.DONE, now, staff.id)
      await repository.updateStatus(
        charged.id,
        OrderStatus.READY,
        now,
        staff.id,
      )
      await repository.cancel(refunded.id, refunded.user.id, now)

      const entries = [
        ...(await allPages(OrderScope.OPEN)),
        ...(await allPages(OrderScope.CLOSED)),
      ].filter((order) => [charged.id, refunded.id, cash].includes(order.id))

      expect(
        entries.map(({ id, handedOutAt, charged: cents }) => ({
          id,
          handedOutAt,
          charged: cents,
        })),
      ).toEqual(
        expect.arrayContaining([
          { id: charged.id, handedOutAt: now.toISOString(), charged: 600 },
          { id: refunded.id, handedOutAt: null, charged: 0 },
          { id: cash, handedOutAt: null, charged: 0 },
        ]),
      )
      expect(entries).toHaveLength(3)
    })

    it('should find nothing for a status outside of the scope', async () => {
      const ordered = await placeAt(nowInSeconds())

      expect(
        await repository.findPage(OrderScope.CLOSED, OrderStatus.ORDERED, 1),
      ).toMatchObject({ orders: [], total: 0 })
      expect(await listed(OrderScope.OPEN, [ordered.id])).toHaveLength(1)
    })

    it('should split the scope into pages and count all of its orders', async () => {
      const user = await seedUser()
      const paymentMethodId = await seedPaymentMethod()
      const colaId = await seedItem()
      const ids: number[] = []
      for (let index = 0; index <= ADMIN_ORDERS_PAGE_SIZE; index++) {
        const order = await place(
          user.id,
          { paymentMethodId, note: '', lines: [item(colaId, 1)] },
          nowInSeconds(),
        )
        ids.push(order.id)
      }

      const first = await repository.findPage(OrderScope.OPEN, undefined, 1)
      const second = await repository.findPage(OrderScope.OPEN, undefined, 2)

      expect(first.orders).toHaveLength(ADMIN_ORDERS_PAGE_SIZE)
      expect(first.total).toBeGreaterThan(ADMIN_ORDERS_PAGE_SIZE)
      expect(second.total).toBe(first.total)
      const pagedIds = [...first.orders, ...second.orders].map(({ id }) => id)
      expect(new Set(pagedIds).size).toBe(pagedIds.length)
      expect(await listed(OrderScope.OPEN, ids)).toHaveLength(ids.length)
    })

    it('should count the lockable orders of every page and status', async () => {
      const ordered = await placeAt(nowInSeconds())
      const before = await repository.findPage(
        OrderScope.CLOSED,
        OrderStatus.DONE,
        1,
      )

      await repository.setLocked(ordered.id, true)

      expect(
        (await repository.findPage(OrderScope.CLOSED, OrderStatus.DONE, 1))
          .lockable,
      ).toBe(before.lockable - 1)
    })

    describe('search', () => {
      const placeNoted = async (note: string) => {
        const user = await seedUser()
        const paymentMethodId = await seedPaymentMethod()
        const colaId = await seedItem()
        const order = await place(
          user.id,
          { paymentMethodId, note, lines: [item(colaId, 1)] },
          nowInSeconds(),
        )
        return { order, user }
      }

      it('should find an order by its note and count only the found ones', async () => {
        const note = uniqueName('Ketchup')
        const { order } = await placeNoted(note)
        await placeNoted(uniqueName('Mayo'))

        const result = await repository.findPage(
          OrderScope.OPEN,
          undefined,
          1,
          `  ${note}  `,
        )

        expect(result.orders.map(({ id }) => id)).toEqual([order.id])
        expect(result.total).toBe(1)
      })

      it('should find an order by the name of its user', async () => {
        const { order, user } = await placeNoted('')

        const result = await repository.findPage(
          OrderScope.OPEN,
          undefined,
          1,
          user.username.toUpperCase(),
        )

        expect(result.orders.map(({ id }) => id)).toContain(order.id)
      })

      it.each(['', '#'])(
        'should find an order by its number with the prefix "%s"',
        async (prefix) => {
          const { order } = await placeNoted('')

          const result = await repository.findPage(
            OrderScope.OPEN,
            undefined,
            1,
            `${prefix}${order.id}`,
          )

          expect(result.orders.map(({ id }) => id)).toContain(order.id)
        },
      )

      it('should take a percent sign as itself', async () => {
        await placeNoted(uniqueName('Cola'))

        const result = await repository.findPage(
          OrderScope.OPEN,
          undefined,
          1,
          `%${randomUUID()}`,
        )

        expect(result).toMatchObject({ orders: [], total: 0 })
      })
    })
  })

  describe('findOpenOfUsers', () => {
    it('should list the open orders of the given users oldest first, not the closed ones or those of others', async () => {
      const older = await placeOpenOrder(new Date('2026-01-01T10:00:00.000Z'))
      const newer = await placeOpenOrder(new Date('2026-01-01T11:00:00.000Z'))
      const done = await placeOpenOrder()
      const other = await placeOpenOrder()
      await drizzleSetup.db
        .update(ordersTable)
        .set({ status: OrderStatus.READY, isPaid: true })
        .where(eq(ordersTable.id, older.id))
      await drizzleSetup.db
        .update(ordersTable)
        .set({ isPaid: false })
        .where(eq(ordersTable.id, newer.id))
      await drizzleSetup.db
        .update(ordersTable)
        .set({ status: OrderStatus.DONE })
        .where(eq(ordersTable.id, done.id))

      const open = await repository.findOpenOfUsers([
        newer.user.id,
        older.user.id,
        done.user.id,
      ])

      expect(open).toEqual([
        { id: older.id, status: OrderStatus.READY, isPaid: true },
        { id: newer.id, status: OrderStatus.ORDERED, isPaid: false },
      ])
      expect(open.map((order) => order.id)).not.toContain(other.id)
    })

    it('should resolve an empty list for no users', async () => {
      expect(await repository.findOpenOfUsers([])).toEqual([])
    })
  })

  describe('findOwner', () => {
    it('should resolve the user who placed the order', async () => {
      const { id, user } = await placeOpenOrder()

      expect(await repository.findOwner(id)).toBe(user.id)
    })

    it('should resolve null for an order that does not exist', async () => {
      expect(await repository.findOwner(999999)).toBeNull()
    })

    it('should resolve null for an order of nobody', async () => {
      const { id } = await placeOpenOrder()
      await drizzleSetup.db
        .update(ordersTable)
        .set({ userId: null })
        .where(eq(ordersTable.id, id))

      expect(await repository.findOwner(id)).toBeNull()
    })
  })

  describe('updateStatus', () => {
    it('should return the previous status', async () => {
      const { id } = await placeOpenOrder()

      await expect(
        repository.updateStatus(
          id,
          OrderStatus.READY,
          nowInSeconds(),
          staff.id,
        ),
      ).resolves.toEqual({ from: OrderStatus.ORDERED, money: null })
      await expect(
        repository.updateStatus(id, OrderStatus.DONE, nowInSeconds(), staff.id),
      ).resolves.toEqual({ from: OrderStatus.READY, money: null })
    })

    it('should stamp when the order was handed out and keep it when it goes back to ready', async () => {
      const now = nowInSeconds()
      const { id } = await placeOpenOrder(secondsBefore(now, 180))
      const handedOutAt = secondsBefore(now, 60)

      await repository.updateStatus(
        id,
        OrderStatus.READY,
        secondsBefore(now, 120),
        staff.id,
      )
      expect((await repository.findOrder(id))?.handedOutAt).toBeNull()

      await repository.updateStatus(id, OrderStatus.DONE, handedOutAt, staff.id)
      await repository.updateStatus(id, OrderStatus.READY, now, staff.id)

      expect(await repository.findOrder(id)).toMatchObject({
        status: OrderStatus.READY,
        statusChangedAt: now,
        handedOutAt,
      })
    })

    describe('paid in cash', () => {
      // The counter hands the cash back as it rejects the order, so the flag goes with it.
      it('should resolve the total as the cash to hand back and clear paid when a paid order is rejected', async () => {
        const { id, user } = await placeOpenOrder()
        await repository.setPaid(id, true)

        const { from, money } = await repository.updateStatus(
          id,
          OrderStatus.REJECTED,
          nowInSeconds(),
          staff.id,
        )

        expect(from).toBe(OrderStatus.ORDERED)
        expect(money).toEqual({
          orderId: id,
          userId: user.id,
          total: 500,
          paymentMethod: {
            id: expect.any(Number) as number,
            name: expect.any(String) as string,
          },
          refund: { status: 'none' },
          cashToHandBack: 500,
        })
        expect(await repository.findOrder(id)).toMatchObject({
          status: OrderStatus.REJECTED,
          isPaid: false,
        })
        expect(await balances.findTransactionsOf(user.id)).toEqual([])
      })

      it('should owe no cash for an unpaid order', async () => {
        const { id } = await placeOpenOrder()

        const { money } = await repository.updateStatus(
          id,
          OrderStatus.REJECTED,
          nowInSeconds(),
          staff.id,
        )

        expect(money?.cashToHandBack).toBe(0)
      })
    })

    it('should store the status and when it changed, from ordered to ready to done and back to ready', async () => {
      const now = nowInSeconds()
      const orderedAt = secondsBefore(now, 180)
      const { id } = await placeOpenOrder(orderedAt)

      const changes: [OrderStatus, Date][] = [
        [OrderStatus.READY, secondsBefore(now, 120)],
        [OrderStatus.DONE, secondsBefore(now, 60)],
        [OrderStatus.READY, now],
      ]
      for (const [status, changedAt] of changes) {
        await repository.updateStatus(id, status, changedAt, staff.id)

        expect(await repository.findOrder(id)).toMatchObject({
          status,
          createdAt: orderedAt,
          statusChangedAt: changedAt,
        })
      }
    })

    it('should give the stock back once when a ready order is rejected', async () => {
      const { id, colaId } = await placeOpenOrder()
      await updateOrder(id, { status: OrderStatus.READY })

      await repository.updateStatus(
        id,
        OrderStatus.REJECTED,
        nowInSeconds(),
        staff.id,
      )

      expect((await repository.findOrder(id))?.status).toBe(
        OrderStatus.REJECTED,
      )
      expect(await catalog.findItemStock(colaId)).toBe(5)

      await expectOrderError(
        repository.updateStatus(
          id,
          OrderStatus.REJECTED,
          nowInSeconds(),
          staff.id,
        ),
        ErrorCodes.orderStatusInvalid,
      )
      expect(await catalog.findItemStock(colaId)).toBe(5)
    })

    it('should leave the stock when an ordered order is done', async () => {
      const { id, colaId } = await placeOpenOrder()

      await repository.updateStatus(
        id,
        OrderStatus.DONE,
        nowInSeconds(),
        staff.id,
      )

      expect((await repository.findOrder(id))?.status).toBe(OrderStatus.DONE)
      expect(await catalog.findItemStock(colaId)).toBe(3)
    })

    // the attendee's cancel is not among the counter's changes
    it.each([
      [OrderStatus.REJECTED, OrderStatus.ORDERED],
      [OrderStatus.ORDERED, OrderStatus.CANCELED],
    ])(
      'should refuse a change from %s to %s and change nothing',
      async (from, to) => {
        const { id, colaId } = await placeOpenOrder()
        await updateOrder(id, { status: from })

        await expectOrderError(
          repository.updateStatus(id, to, nowInSeconds(), staff.id),
          ErrorCodes.orderStatusInvalid,
        )

        expect((await repository.findOrder(id))?.status).toBe(from)
        expect(await catalog.findItemStock(colaId)).toBe(3)
      },
    )

    it('should refuse an order that does not exist as not found', async () => {
      await expectOrderError(
        repository.updateStatus(
          999999,
          OrderStatus.READY,
          nowInSeconds(),
          staff.id,
        ),
        ErrorCodes.notFound,
      )
    })

    describe('from the balance', () => {
      // a rejected order is final, so whichever way it took, it refunds once
      it.each([
        [
          'ordered → ready → rejected',
          [OrderStatus.READY, OrderStatus.REJECTED],
        ],
        [
          'ordered → done → ready → rejected',
          [OrderStatus.DONE, OrderStatus.READY, OrderStatus.REJECTED],
        ],
      ])(
        'should refund the payment once on the way %s and clear paid',
        async (_way, statuses) => {
          const now = nowInSeconds()
          const { id, user, colaId } = await placeBalanceOrder()

          const results = []
          for (const status of statuses) {
            results.push(
              await repository.updateStatus(id, status, now, staff.id),
            )
          }
          // the refund is no cash to hand back
          expect(results.at(-1)?.money).toMatchObject({
            refund: {
              status: 'refunded',
              amount: 600,
              balance: { from: 400, to: 1000 },
            },
            cashToHandBack: 0,
          })
          await expectOrderError(
            repository.updateStatus(
              id,
              OrderStatus.REJECTED,
              nowInSeconds(),
              staff.id,
            ),
            ErrorCodes.orderStatusInvalid,
          )

          expect(await repository.findOrder(id)).toMatchObject({
            status: OrderStatus.REJECTED,
            isPaid: false,
          })
          expect(await refundsOf(user.id)).toEqual([
            {
              id: expect.any(Number) as number,
              userId: user.id,
              amount: 600,
              kind: BalanceTransactionKind.REFUND,
              orderId: id,
              createdByUserId: staff.id,
              foodRunId: null,
              createdAt: now,
            },
          ])
          expect(await balances.balanceOf(user.id)).toBe(1000)
          expect(await catalog.findItemStock(colaId)).toBe(5)
        },
      )

      // Ruling R27: the money of a deleted user belongs to nobody, and the order still gives its stock back
      it('should reject the order of a deleted user without a refund', async () => {
        const { id, user, colaId } = await placeBalanceOrder()
        await deleteUser(user.id)

        const { money } = await repository.updateStatus(
          id,
          OrderStatus.REJECTED,
          nowInSeconds(),
          staff.id,
        )

        expect(money).toMatchObject({
          userId: null,
          refund: { status: 'skipped', amount: 600 },
          cashToHandBack: 0,
        })
        expect(await repository.findOrder(id)).toMatchObject({
          userId: null,
          status: OrderStatus.REJECTED,
          isPaid: true,
        })
        expect(await transactionsOfOrder(id)).toEqual([
          expect.objectContaining({
            userId: null,
            amount: -600,
            kind: BalanceTransactionKind.PAYMENT,
          }),
        ])
        expect(await catalog.findItemStock(colaId)).toBe(5)
      })
    })
  })

  describe('setPaid from the balance', () => {
    it('should refuse to clear the paid flag of an order paid from the balance', async () => {
      const { id } = await placeBalanceOrder()

      await expectOrderError(
        repository.setPaid(id, false),
        ErrorCodes.orderPaidByBalance,
      )

      expect((await repository.findOrder(id))?.isPaid).toBe(true)
    })

    it('should answer setting the paid flag of an order paid from the balance as done', async () => {
      const { id, user } = await placeBalanceOrder()

      expect(await repository.setPaid(id, true)).toBe(true)

      expect((await repository.findOrder(id))?.isPaid).toBe(true)
      expect(await balances.balanceOf(user.id)).toBe(400)
    })

    // Ruling R26: the money follows the order's own transactions, never its payment method's kind of today
    it('should change the flag and book no refund for an order of a manual method that is a balance method since', async () => {
      const { id, user, colaId } = await placeOpenOrder()
      const { paymentMethodId } = (await repository.findOrder(id))!
      await balances.seedTransaction(user.id, 1000)
      await updatePaymentMethod(paymentMethodId, {
        kind: PaymentMethodKind.BALANCE,
      })

      expect(await repository.setPaid(id, true)).toBe(true)
      expect(await repository.setPaid(id, false)).toBe(true)
      await repository.cancel(id, user.id, nowInSeconds())

      expect(await repository.findOrder(id)).toMatchObject({
        status: OrderStatus.CANCELED,
        isPaid: false,
      })
      expect(await balances.findTransactionsOf(user.id)).toHaveLength(1)
      expect(await balances.balanceOf(user.id)).toBe(1000)
      expect(await catalog.findItemStock(colaId)).toBe(5)
    })

    // Ruling R26
    it('should keep the flag and still refund once an order paid from the balance whose method is manual since', async () => {
      const { id, user, paymentMethodId } = await placeBalanceOrder()
      await updatePaymentMethod(paymentMethodId, {
        kind: PaymentMethodKind.MANUAL,
      })

      await expectOrderError(
        repository.setPaid(id, false),
        ErrorCodes.orderPaidByBalance,
      )
      await repository.cancel(id, user.id, nowInSeconds())

      expect((await repository.findOrder(id))?.isPaid).toBe(false)
      expect(await refundsOf(user.id)).toEqual([
        expect.objectContaining({ amount: 600, orderId: id }),
      ])
      expect(await balances.balanceOf(user.id)).toBe(1000)
    })
  })

  describe.each([
    ['setPaid', 'isPaid'],
    ['setLocked', 'isLocked'],
  ] as const)('%s', (method, flag) => {
    it(`should set and clear ${flag}`, async () => {
      const { id } = await placeOpenOrder()

      expect(await repository[method](id, true)).toBe(true)
      expect((await repository.findOrder(id))?.[flag]).toBe(true)
      // setting it again changes no row and still finds the order, so a second click isn't answered as not found
      expect(await repository[method](id, true)).toBe(true)
      expect(await repository[method](id, false)).toBe(true)
      expect((await repository.findOrder(id))?.[flag]).toBe(false)
    })

    it('should resolve false for an order that does not exist', async () => {
      expect(await repository[method](999999, true)).toBe(false)
    })
  })

  describe('lockOpen', () => {
    it('should lock the ordered orders that are not locked yet and count them', async () => {
      const { id: first } = await placeOpenOrder()
      const { id: second } = await placeOpenOrder()
      const { id: ready } = await placeOpenOrder()
      await updateOrder(ready, { status: OrderStatus.READY })

      // it locks every ordered order in the database, not only this test's
      expect(await repository.lockOpen()).toBeGreaterThanOrEqual(2)

      const flags = await Promise.all(
        [first, second, ready].map(
          async (id) => (await repository.findOrder(id))?.isLocked,
        ),
      )
      expect(flags).toEqual([true, true, false])
    })
  })

  describe('remove', () => {
    it.each([OrderStatus.ORDERED, OrderStatus.READY])(
      'should delete an order that is %s with its lines and give its stock back',
      async (status) => {
        const { id, colaId } = await placeOpenOrder()
        await updateOrder(id, { status })

        expect(
          await repository.remove(id, nowInSeconds(), staff.id),
        ).not.toBeNull()

        expect(await repository.findOrder(id)).toBeNull()
        expect(await repository.findLines(id)).toEqual([])
        expect(await catalog.findItemStock(colaId)).toBe(5)
      },
    )

    // a done order was handed out, a rejected or canceled one gave its stock back when it got its status
    it.each([OrderStatus.DONE, OrderStatus.REJECTED, OrderStatus.CANCELED])(
      'should delete an order that is %s and leave the stock',
      async (status) => {
        const { id, colaId } = await placeOpenOrder()
        await updateOrder(id, { status })

        expect(
          await repository.remove(id, nowInSeconds(), staff.id),
        ).not.toBeNull()

        expect(await repository.findOrder(id)).toBeNull()
        expect(await catalog.findItemStock(colaId)).toBe(3)
      },
    )

    // a counter sale undone at once: its items went back on the shelf
    it('should give the stock of a done order back when asked to restock', async () => {
      const { id, colaId } = await placeOpenOrder()
      await updateOrder(id, { status: OrderStatus.DONE })

      expect(
        await repository.remove(id, nowInSeconds(), staff.id, true),
      ).not.toBeNull()

      expect(await repository.findOrder(id)).toBeNull()
      expect(await catalog.findItemStock(colaId)).toBe(5)
    })

    // their stock went back when they got their status, so a restock would count it twice
    it.each([OrderStatus.REJECTED, OrderStatus.CANCELED])(
      'should leave the stock of an order that is %s when asked to restock',
      async (status) => {
        const { id, colaId } = await placeOpenOrder()
        await updateOrder(id, { status })

        expect(
          await repository.remove(id, nowInSeconds(), staff.id, true),
        ).not.toBeNull()

        expect(await catalog.findItemStock(colaId)).toBe(3)
      },
    )

    it('should resolve null for an order that does not exist', async () => {
      expect(
        await repository.remove(999999, nowInSeconds(), staff.id),
      ).toBeNull()
    })

    describe('from the balance', () => {
      it('should refund the payment of an unfinished order and give its stock back', async () => {
        const now = nowInSeconds()
        const { id, user, colaId, paymentMethodId } = await placeBalanceOrder()

        expect(await repository.remove(id, now, staff.id)).toEqual({
          orderId: id,
          userId: user.id,
          total: 600,
          paymentMethod: {
            id: paymentMethodId,
            name: expect.any(String) as string,
          },
          refund: {
            status: 'refunded',
            amount: 600,
            balance: { from: 400, to: 1000 },
          },
          cashToHandBack: 0,
        })

        expect(await repository.findOrder(id)).toBeNull()
        // the transactions stay without the deleted order
        expect(await balances.findTransactionsOf(user.id)).toEqual([
          expect.objectContaining({ kind: BalanceTransactionKind.TOP_UP }),
          expect.objectContaining({
            amount: -600,
            kind: BalanceTransactionKind.PAYMENT,
            orderId: null,
          }),
          {
            id: expect.any(Number) as number,
            userId: user.id,
            amount: 600,
            kind: BalanceTransactionKind.REFUND,
            orderId: null,
            createdByUserId: staff.id,
            foodRunId: null,
            createdAt: now,
          },
        ])
        expect(await balances.balanceOf(user.id)).toBe(1000)
        expect(await catalog.findItemStock(colaId)).toBe(5)
      })

      // the items were handed out: deleting the order tidies the queue, it does not undo the sale
      it('should keep the payment of a done order and leave the stock', async () => {
        const { id, user, colaId } = await placeBalanceOrder()
        await updateOrder(id, { status: OrderStatus.DONE })

        expect(
          (await repository.remove(id, nowInSeconds(), staff.id))?.refund,
        ).toEqual({ status: 'kept', amount: 600 })

        expect(await repository.findOrder(id)).toBeNull()
        expect(await refundsOf(user.id)).toEqual([])
        expect(await balances.balanceOf(user.id)).toBe(400)
        expect(await catalog.findItemStock(colaId)).toBe(3)
      })

      // the counter's undo of a sale it just made: the items are back on the shelf, so the money goes back too
      it('should refund the payment of a done order and give its stock back when asked to restock', async () => {
        const { id, user, colaId } = await placeBalanceOrder()
        await updateOrder(id, { status: OrderStatus.DONE })

        expect(
          (await repository.remove(id, nowInSeconds(), staff.id, true))?.refund,
        ).toEqual({
          status: 'refunded',
          amount: 600,
          balance: { from: 400, to: 1000 },
        })

        expect(await refundsOf(user.id)).toEqual([
          expect.objectContaining({ amount: 600 }),
        ])
        expect(await balances.balanceOf(user.id)).toBe(1000)
        expect(await catalog.findItemStock(colaId)).toBe(5)
      })

      it('should resolve the refund as skipped for the order of a deleted user', async () => {
        const { id, user } = await placeBalanceOrder()
        await deleteUser(user.id)

        expect(await repository.remove(id, nowInSeconds(), staff.id)).toEqual(
          expect.objectContaining({
            userId: null,
            refund: { status: 'skipped', amount: 600 },
          }) as unknown,
        )
        expect(await repository.findOrder(id)).toBeNull()
      })

      it('should book nothing when the order was refunded already', async () => {
        const { id, user } = await placeBalanceOrder()
        await repository.cancel(id, user.id, nowInSeconds())

        const money = await repository.remove(id, nowInSeconds(), staff.id)

        expect(money?.refund).toEqual({ status: 'none' })
        expect(money?.cashToHandBack).toBe(0)
        expect(await refundsOf(user.id)).toHaveLength(1)
        expect(await balances.balanceOf(user.id)).toBe(1000)
      })

      // only a done order keeps its payment; a rejected one whose user was deleted could never be refunded
      it('should resolve the refund of a rejected order of a deleted user as skipped', async () => {
        const { id, user } = await placeBalanceOrder()
        await updateOrder(id, { status: OrderStatus.REJECTED })
        await deleteUser(user.id)

        expect(
          (await repository.remove(id, nowInSeconds(), staff.id))?.refund,
        ).toEqual({ status: 'skipped', amount: 600 })
      })
    })

    describe('paid in cash', () => {
      it.each([OrderStatus.ORDERED, OrderStatus.READY])(
        'should owe the cash of a paid order that is %s',
        async (status) => {
          const { id, user } = await placeOpenOrder()
          await updateOrder(id, { status, isPaid: true })

          expect(await repository.remove(id, nowInSeconds(), staff.id)).toEqual(
            expect.objectContaining({
              refund: { status: 'none' },
              cashToHandBack: 500,
            }) as unknown,
          )
          expect(await balances.findTransactionsOf(user.id)).toEqual([])
        },
      )

      // the attendee's cancel left the paid flag as the mark of cash owed
      it('should owe the cash of a canceled order that is still paid', async () => {
        const { id, user } = await placeOpenOrder()
        await repository.setPaid(id, true)
        await repository.cancel(id, user.id, nowInSeconds())

        expect(
          (await repository.remove(id, nowInSeconds(), staff.id))
            ?.cashToHandBack,
        ).toBe(500)
      })

      // the rejection handed the cash back already and cleared paid
      it('should owe nothing for a rejected order', async () => {
        const { id } = await placeOpenOrder()
        await repository.setPaid(id, true)
        await repository.updateStatus(
          id,
          OrderStatus.REJECTED,
          nowInSeconds(),
          staff.id,
        )

        expect(
          (await repository.remove(id, nowInSeconds(), staff.id))
            ?.cashToHandBack,
        ).toBe(0)
      })

      it('should owe nothing for a paid done order, which keeps its payment', async () => {
        const { id } = await placeOpenOrder()
        await updateOrder(id, { status: OrderStatus.DONE, isPaid: true })

        expect(
          (await repository.remove(id, nowInSeconds(), staff.id))
            ?.cashToHandBack,
        ).toBe(0)
      })

      // the counter's undo of a cash sale gives the cash back with the items
      it('should owe the cash of a paid done order when asked to restock', async () => {
        const { id } = await placeOpenOrder()
        await updateOrder(id, { status: OrderStatus.DONE, isPaid: true })

        expect(
          (await repository.remove(id, nowInSeconds(), staff.id, true))
            ?.cashToHandBack,
        ).toBe(500)
      })

      it('should owe nothing for an unpaid order', async () => {
        const { id } = await placeOpenOrder()

        expect(
          (await repository.remove(id, nowInSeconds(), staff.id))
            ?.cashToHandBack,
        ).toBe(0)
      })
    })
  })

  describe('sell', () => {
    it('charges the discounted price at the counter', async () => {
      const paymentMethodId = await seedPaymentMethod()
      const colaId = await seedItem({ price: 250, stock: 5 })
      const discountId = await seedDiscount({
        targets: [{ kind: DiscountTargetKind.ITEM, targetId: colaId }],
      })

      const { id } = await sell(
        staff.id,
        {
          paymentMethodId,
          lines: [item(colaId, 2)],
          expectedPrices: {
            [expectedPriceKey(OrderLineKind.ITEM, colaId)]: 200,
          },
        },
        nowInSeconds(),
      )

      expect(await repository.findLines(id)).toEqual([
        expect.objectContaining({
          itemId: colaId,
          price: 200,
          listPrice: 250,
          discountId,
        }) as unknown,
      ])
    })

    it('should store a done, paid and locked order without a user for a manual method without a card', async () => {
      const now = nowInSeconds()
      const paymentMethodId = await seedPaymentMethod()
      const colaName = uniqueName('Cola')
      const colaId = await seedItem({ name: colaName, price: 250, stock: 5 })

      const { id, balance, isCharged } = await sell(
        staff.id,
        { paymentMethodId, lines: [item(colaId, 2)] },
        now,
      )

      expect(balance).toBeNull()
      expect(isCharged).toBe(false)
      expect(await repository.findOrder(id)).toEqual({
        id,
        userId: null,
        paymentMethodId,
        status: OrderStatus.DONE,
        isLocked: true,
        isPaid: true,
        note: '',
        createdAt: now,
        statusChangedAt: now,
        // a counter sale is handed out as it is stored
        handedOutAt: now,
      })
      expect(await repository.findLines(id)).toEqual([
        {
          id: expect.any(Number) as number,
          orderId: id,
          itemId: colaId,
          itemGroupId: null,
          name: colaName,
          price: 250,
          listPrice: 250,
          discountId: null,
          quantity: 2,
          contents: null,
        },
      ])
      expect(await catalog.findItemStock(colaId)).toBe(3)
    })

    it("should store the order for the card's user with a manual method and give their balance untouched", async () => {
      const user = await seedUser()
      const uid = uniqueCardUid()
      await balances.linkCard(user.id, uid, nowInSeconds())
      await balances.seedTransaction(user.id, 700)
      const paymentMethodId = await seedPaymentMethod()
      const colaId = await seedItem({ price: 250 })

      const { id, balance, isCharged } = await sell(
        staff.id,
        {
          paymentMethodId,
          lines: [item(colaId, 1)],
          cardUid: uid.toLowerCase(),
        },
        nowInSeconds(),
      )

      expect(balance).toBe(700)
      expect(isCharged).toBe(false)
      expect(await repository.findOrder(id)).toMatchObject({
        userId: user.id,
        status: OrderStatus.DONE,
        isPaid: true,
      })
      expect(await balances.findTransactionsOf(user.id)).toHaveLength(1)
    })

    it("should charge the card's user with a balance method, booked by the staff user", async () => {
      const now = nowInSeconds()
      const user = await seedUser()
      const uid = uniqueCardUid()
      await balances.linkCard(user.id, uid, now)
      await balances.seedTransaction(user.id, 1000)
      const paymentMethodId = await seedPaymentMethod({
        kind: PaymentMethodKind.BALANCE,
      })
      const colaId = await seedItem({ price: 300, stock: 5 })

      const { id, balance, isCharged } = await sell(
        staff.id,
        { paymentMethodId, lines: [item(colaId, 2)], cardUid: uid },
        now,
      )

      expect(balance).toBe(400)
      expect(isCharged).toBe(true)
      expect(await repository.findOrder(id)).toMatchObject({
        userId: user.id,
        status: OrderStatus.DONE,
        isLocked: true,
        isPaid: true,
      })
      expect(await balances.findTransactionsOf(user.id)).toEqual([
        expect.objectContaining({ kind: BalanceTransactionKind.TOP_UP }),
        {
          id: expect.any(Number) as number,
          userId: user.id,
          amount: -600,
          kind: BalanceTransactionKind.PAYMENT,
          orderId: id,
          createdByUserId: staff.id,
          foodRunId: null,
          createdAt: now,
        },
      ])
      expect(await balances.balanceOf(user.id)).toBe(400)
      expect(await catalog.findItemStock(colaId)).toBe(3)
    })

    it("should book no payment for a free sale to the card's user with a balance method", async () => {
      const user = await seedUser()
      const uid = uniqueCardUid()
      await balances.linkCard(user.id, uid, nowInSeconds())
      await balances.seedTransaction(user.id, 300)
      const paymentMethodId = await seedPaymentMethod({
        kind: PaymentMethodKind.BALANCE,
      })
      const waterId = await seedItem({ price: 0, stock: 5 })

      const { id, balance, isCharged } = await sell(
        staff.id,
        { paymentMethodId, lines: [item(waterId, 1)], cardUid: uid },
        nowInSeconds(),
      )

      expect(balance).toBe(300)
      expect(isCharged).toBe(true)
      expect(await repository.findOrder(id)).toMatchObject({ isPaid: true })
      expect(await transactionsOfOrder(id)).toEqual([])
      expect(await balances.findTransactionsOf(user.id)).toHaveLength(1)
    })

    it.each([
      ['a balance method without a card', PaymentMethodKind.BALANCE, undefined],
      ['an unknown card', PaymentMethodKind.MANUAL, '0F0F0F0F0F0F'],
      ['an invalid card', PaymentMethodKind.MANUAL, 'zz'],
    ])('should refuse %s and change nothing', async (_name, kind, cardUid) => {
      const paymentMethodId = await seedPaymentMethod({ kind })
      const colaId = await seedItem({ stock: 5 })

      await expectOrderError(
        repository.sell(
          staff.id,
          { paymentMethodId, lines: [item(colaId, 1)], cardUid },
          nowInSeconds(),
        ),
        ErrorCodes.orderCardUnknown,
      )

      expect(await ordersPaidWith(paymentMethodId)).toEqual([])
      expect(await catalog.findItemStock(colaId)).toBe(5)
    })

    it('should refuse a sale above the balance and change nothing', async () => {
      const user = await seedUser()
      const uid = uniqueCardUid()
      await balances.linkCard(user.id, uid, nowInSeconds())
      await balances.seedTransaction(user.id, 500)
      const paymentMethodId = await seedPaymentMethod({
        kind: PaymentMethodKind.BALANCE,
      })
      const colaId = await seedItem({ price: 300, stock: 5 })

      await expectOrderError(
        repository.sell(
          staff.id,
          { paymentMethodId, lines: [item(colaId, 2)], cardUid: uid },
          nowInSeconds(),
        ),
        ErrorCodes.orderBalanceInsufficient,
      )

      expect(await ordersPaidWith(paymentMethodId)).toEqual([])
      expect(await catalog.findItemStock(colaId)).toBe(5)
      expect(await balances.balanceOf(user.id)).toBe(500)
    })

    it('should refuse an inactive payment method', async () => {
      const paymentMethodId = await seedPaymentMethod({ isActive: false })
      const colaId = await seedItem({ stock: 5 })

      await expectOrderError(
        repository.sell(
          staff.id,
          { paymentMethodId, lines: [item(colaId, 1)] },
          nowInSeconds(),
        ),
        ErrorCodes.orderPaymentMethodUnavailable,
      )

      expect(await catalog.findItemStock(colaId)).toBe(5)
    })
  })

  describe('report', () => {
    // The report counts every order in the database
    const totalsNamed = async (names: string[]) =>
      (await repository.report()).itemTotals.filter((total) =>
        names.includes(total.name),
      )

    it('should count the items of the ordered and ready orders, a bundle as its items, and not those of a canceled one', async () => {
      const user = await seedUser()
      const paymentMethodId = await seedPaymentMethod()
      const colaName = uniqueName('Cola')
      const colaId = await seedItem({ name: colaName })
      const pizzaName = uniqueName('Pizza')
      const pizzaId = await seedItem({ name: pizzaName })
      const menuId = await seedBundle([
        { itemId: colaId, quantity: 2 },
        { itemId: pizzaId, quantity: 1 },
      ])
      const order = async (
        lines: RequestedOrderLine[],
        status: OrderStatus,
      ) => {
        const { id } = await place(
          user.id,
          { paymentMethodId, note: '', lines },
          nowInSeconds(),
        )
        await updateOrder(id, { status })
      }
      await order([item(colaId, 2)], OrderStatus.ORDERED)
      await order([bundle(menuId, 1)], OrderStatus.READY)
      await order([item(colaId, 5)], OrderStatus.CANCELED)

      expect(await totalsNamed([colaName, pizzaName])).toEqual([
        { itemId: colaId, name: colaName, ordered: 2, ready: 2, done: 0 },
        { itemId: pizzaId, name: pizzaName, ordered: 0, ready: 1, done: 0 },
      ])
    })

    // Review Focus 3, Ruling R13: the item's own lines lost its id when it was deleted, the bundle's contents still
    // hold it
    it('should count a deleted item under its name in one row, its own lines and those of bundles', async () => {
      const user = await seedUser()
      const paymentMethodId = await seedPaymentMethod()
      const mateName = uniqueName('Mate')
      const mateId = await seedItem({ name: mateName })
      const menuId = await seedBundle([{ itemId: mateId, quantity: 2 }])
      const { id } = await place(
        user.id,
        {
          paymentMethodId,
          note: '',
          lines: [item(mateId, 1), bundle(menuId, 1)],
        },
        nowInSeconds(),
      )
      await updateOrder(id, { status: OrderStatus.DONE })

      await catalog.deleteBundles([menuId])
      await catalog.deleteItems([mateId])

      expect(await totalsNamed([mateName])).toEqual([
        { itemId: null, name: mateName, ordered: 0, ready: 0, done: 3 },
      ])
    })

    // Ruling R13
    it("should name a renamed item's row after its newest order", async () => {
      const now = nowInSeconds()
      const user = await seedUser()
      const paymentMethodId = await seedPaymentMethod()
      const colaId = await seedItem({ name: uniqueName('Cola') })
      await place(
        user.id,
        { paymentMethodId, note: '', lines: [item(colaId, 1)] },
        secondsBefore(now, 60),
      )
      const newName = uniqueName('Cola Zero')
      await updateItem(colaId, { name: newName })
      await place(
        user.id,
        { paymentMethodId, note: '', lines: [item(colaId, 2)] },
        now,
      )

      const { itemTotals } = await repository.report()

      expect(itemTotals.filter((total) => total.itemId === colaId)).toEqual([
        { itemId: colaId, name: newName, ordered: 3, ready: 0, done: 0 },
      ])
    })

    it('should sum the done orders per payment method, by its name', async () => {
      const user = await seedUser()
      const cashName = uniqueName('Bar')
      const cashId = await seedPaymentMethod({ name: cashName })
      const cardName = uniqueName('Karte')
      const cardId = await seedPaymentMethod({ name: cardName })
      const voucherId = await seedPaymentMethod()
      const colaId = await seedItem({ price: 250 })
      const menuId = await seedBundle([{ itemId: colaId, quantity: 2 }], {
        price: 400,
      })
      const order = async (
        paymentMethodId: number,
        lines: RequestedOrderLine[],
        values: Partial<OrdersTableNew>,
      ) => {
        const { id } = await place(
          user.id,
          { paymentMethodId, note: '', lines },
          nowInSeconds(),
        )
        await updateOrder(id, values)
      }
      await order(cashId, [item(colaId, 2)], {
        status: OrderStatus.DONE,
        isPaid: true,
      })
      await order(cashId, [item(colaId, 1), bundle(menuId, 2)], {
        status: OrderStatus.DONE,
      })
      await order(cashId, [item(colaId, 4)], { status: OrderStatus.READY })
      await order(cashId, [item(colaId, 3)], { status: OrderStatus.REJECTED })
      await order(cardId, [bundle(menuId, 1)], {
        status: OrderStatus.DONE,
        isPaid: true,
      })
      await order(voucherId, [item(colaId, 1)], { status: OrderStatus.READY })

      const { revenue } = await repository.report()

      expect(
        revenue.filter((row) =>
          [cashId, cardId, voucherId].includes(row.paymentMethodId),
        ),
      ).toEqual([
        {
          paymentMethodId: cashId,
          name: cashName,
          orders: 2,
          total: 2 * 250 + 250 + 2 * 400,
          unpaidTotal: 250 + 2 * 400,
          discountGiven: 0,
        },
        {
          paymentMethodId: cardId,
          name: cardName,
          orders: 1,
          total: 400,
          unpaidTotal: 0,
          discountGiven: 0,
        },
      ])
    })
  })

  describe('report discounts', () => {
    // A done order of 2 colas at 200 instead of 250 and 1 menu at 900 instead of 1000 under two discounts, and an open
    // order that gives nothing yet
    const sellDiscounted = async () => {
      const user = await seedUser()
      const paymentMethodId = await seedPaymentMethod()
      const colaId = await seedItem({ price: 250, stock: 10 })
      const menuId = await seedBundle([{ itemId: colaId, quantity: 1 }], {
        price: 1000,
      })
      const colaDiscountId = await seedDiscount({
        targets: [{ kind: DiscountTargetKind.ITEM, targetId: colaId }],
      })
      const menuDiscountId = await seedDiscount({
        kind: DiscountKind.FIXED_PRICE,
        value: 900,
        targets: [{ kind: DiscountTargetKind.ITEM_GROUP, targetId: menuId }],
      })
      const { id } = await place(
        user.id,
        {
          paymentMethodId,
          note: '',
          lines: [item(colaId, 2), bundle(menuId, 1)],
        },
        nowInSeconds(),
      )
      await updateOrder(id, { status: OrderStatus.DONE })
      await place(
        user.id,
        { paymentMethodId, note: '', lines: [item(colaId, 1)] },
        nowInSeconds(),
      )
      return { id, paymentMethodId, colaDiscountId, menuDiscountId }
    }

    it('shows the discount given per discount and in total', async () => {
      const { paymentMethodId, colaDiscountId, menuDiscountId } =
        await sellDiscounted()

      const report = await repository.report()

      const own = report.discounts.filter(
        ({ id }) => id === colaDiscountId || id === menuDiscountId,
      )
      expect(own).toHaveLength(2)
      expect(own).toEqual(
        expect.arrayContaining([
          {
            id: colaDiscountId,
            name: expect.any(String) as string,
            count: 2,
            given: 100,
          },
          {
            id: menuDiscountId,
            name: expect.any(String) as string,
            count: 1,
            given: 100,
          },
        ]) as unknown,
      )
      expect(report.totalGiven).toBe(
        report.discounts.reduce((sum, { given }) => sum + given, 0),
      )
      expect(
        report.revenue.find((row) => row.paymentMethodId === paymentMethodId),
      ).toMatchObject({ total: 2 * 200 + 900, discountGiven: 200 })
    })

    it('keeps the discount given after the discount was deleted', async () => {
      const { id, colaDiscountId, menuDiscountId } = await sellDiscounted()

      await discounts.remove(colaDiscountId)
      await discounts.remove(menuDiscountId)

      const report = await repository.report()
      expect(
        report.discounts.filter(
          ({ id: discountId }) =>
            discountId === colaDiscountId || discountId === menuDiscountId,
        ),
      ).toEqual([])
      // Other spec files may sell under deleted discounts at the same time, so the row holds at least these lines
      const deleted = report.discounts.at(-1)
      expect(deleted).toMatchObject({ id: null, name: '' })
      expect(deleted?.given).toBeGreaterThanOrEqual(200)
      const lines = (await repository.findLines(id)).map(
        ({ price, listPrice, discountId }) => ({
          price,
          listPrice,
          discountId,
        }),
      )
      expect(lines).toEqual([
        { price: 200, listPrice: 250, discountId: null },
        { price: 900, listPrice: 1000, discountId: null },
      ])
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

    // Both lock the order's row, so one goes after the other. Which goes first depends on the timing; that exactly one
    // of them wins and the stock matches it doesn't.
    it("should let either the attendee's cancel or the counter's ready win, ten times", async () => {
      for (let round = 0; round < 10; round++) {
        const { id, user, colaId } = await placeOpenOrder()

        const [cancel, ready] = await Promise.allSettled([
          poolRepository.cancel(id, user.id, nowInSeconds()),
          poolRepository.updateStatus(
            id,
            OrderStatus.READY,
            nowInSeconds(),
            staff.id,
          ),
        ])

        const order = await repository.findOrder(id)
        const stock = await catalog.findItemStock(colaId)
        expect([
          {
            cancel: {
              value: expect.objectContaining({ orderId: id }) as unknown,
            },
            ready: { refused: ErrorCodes.orderStatusInvalid },
            status: OrderStatus.CANCELED,
            stock: 5,
          },
          {
            cancel: { refused: ErrorCodes.orderNotCancelable },
            ready: { value: { from: OrderStatus.ORDERED, money: null } },
            status: OrderStatus.READY,
            stock: 3,
          },
        ]).toContainEqual({
          cancel: outcomeOf(cancel),
          ready: outcomeOf(ready),
          status: order?.status,
          stock,
        })
      }
    })

    // A lock that lands first refuses the cancel; a cancel that lands first is followed by the lock, which changes
    // nothing else
    it("should let either the attendee's cancel or the counter's lock win, ten times", async () => {
      for (let round = 0; round < 10; round++) {
        const { id, user, colaId } = await placeOpenOrder()

        const [cancel, lock] = await Promise.allSettled([
          poolRepository.cancel(id, user.id, nowInSeconds()),
          poolRepository.setLocked(id, true),
        ])

        const order = await repository.findOrder(id)
        const stock = await catalog.findItemStock(colaId)
        expect([
          {
            cancel: {
              value: expect.objectContaining({ orderId: id }) as unknown,
            },
            lock: { value: true },
            status: OrderStatus.CANCELED,
            isLocked: true,
            stock: 5,
          },
          {
            cancel: { refused: ErrorCodes.orderNotCancelable },
            lock: { value: true },
            status: OrderStatus.ORDERED,
            isLocked: true,
            stock: 3,
          },
        ]).toContainEqual({
          cancel: outcomeOf(cancel),
          lock: outcomeOf(lock),
          status: order?.status,
          isLocked: order?.isLocked,
          stock,
        })
      }
    })

    // Review Focus 2: both lock the user's row before they read the balance, so the second one sees the payment of the
    // first. The orders hold different items, so nothing but the user's row puts them one after the other.
    it('should pay only one of two orders at once that the balance covers once, five times', async () => {
      const paymentMethodId = await seedPaymentMethod({
        kind: PaymentMethodKind.BALANCE,
      })

      for (let round = 0; round < 5; round++) {
        const user = await seedUser()
        await balances.seedTransaction(user.id, 1000)
        const colaId = await seedItem({ price: 600 })
        const pizzaId = await seedItem({ price: 600 })

        const results = await Promise.allSettled(
          [colaId, pizzaId].map((itemId) =>
            poolRepository.place(
              user.id,
              { paymentMethodId, note: '', lines: [item(itemId, 1)] },
              nowInSeconds(),
            ),
          ),
        )

        orderIds.push(
          ...results.flatMap((result) =>
            result.status === 'fulfilled' ? [result.value.id] : [],
          ),
        )
        const outcomes = results.map((result) =>
          result.status === 'fulfilled' ? 'placed' : reasonOf(result.reason),
        )
        expect(outcomes).toHaveLength(2)
        expect(outcomes).toContain('placed')
        expect(outcomes).toContain(ErrorCodes.orderBalanceInsufficient)
        expect(await balances.balanceOf(user.id)).toBe(400)
      }
    })

    // Ruling R27: a change that may refund locks the user's row before the order's and the items', as a place of the
    // same user does before the items, so neither waits for the other in a circle. The place starts a little later in
    // every round, so it meets the change at another step each time. A place of a manual method charges nothing and
    // still locks the user's row: its order's foreign key would otherwise lock that row only after the items, the
    // reverse of the change.
    const refundingChanges = [
      [
        'cancel',
        (id: number, userId: number) =>
          poolRepository.cancel(id, userId, nowInSeconds()),
      ],
      [
        'reject',
        (id: number) =>
          poolRepository.updateStatus(
            id,
            OrderStatus.REJECTED,
            nowInSeconds(),
            staff.id,
          ),
      ],
      [
        'remove',
        async (id: number) => {
          await poolRepository.remove(id, nowInSeconds(), staff.id)
        },
      ],
    ] as const
    it.each(
      refundingChanges.flatMap(([name, change]) =>
        [PaymentMethodKind.BALANCE, PaymentMethodKind.MANUAL].map(
          (kind) => [name, kind, change] as const,
        ),
      ),
    )(
      'should %s a balance order while its user places another of the same item with a %s method without a deadlock, ten times',
      async (_change, placedKind, change) => {
        const balanceMethodId = await seedPaymentMethod({
          kind: PaymentMethodKind.BALANCE,
        })
        const placedMethodId = await (placedKind === PaymentMethodKind.BALANCE
          ? balanceMethodId
          : seedPaymentMethod({ kind: placedKind }))
        const colaId = await seedItem({ price: 100, stock: 100 })
        const user = await seedUser()
        await balances.seedTransaction(user.id, 10_000)
        const lines = [item(colaId, 1)]

        for (let round = 0; round < 10; round++) {
          const { id } = await place(
            user.id,
            { paymentMethodId: balanceMethodId, note: '', lines },
            nowInSeconds(),
          )

          const [changed, placed] = await Promise.allSettled([
            change(id, user.id),
            new Promise((resolve) => setTimeout(resolve, round % 5)).then(() =>
              poolRepository.place(
                user.id,
                { paymentMethodId: placedMethodId, note: '', lines },
                nowInSeconds(),
              ),
            ),
          ])

          if (placed.status === 'fulfilled') {
            orderIds.push(placed.value.id)
          }
          expect({
            changed: changed.status === 'fulfilled' || reasonOf(changed.reason),
            placed: placed.status === 'fulfilled' || reasonOf(placed.reason),
          }).toEqual({ changed: true, placed: true })
        }

        // each round charged 100 for the balance order and refunded it, and charged 100 more for a balance place
        const placedCharges = placedKind === PaymentMethodKind.BALANCE ? 10 : 0
        expect(await balances.balanceOf(user.id)).toBe(
          10_000 - placedCharges * 100,
        )
        expect(await catalog.findItemStock(colaId)).toBe(100 - 10)
      },
    )

    // Ruling R27: the order's user is read before their row is locked; a user deleted in between leaves the order
    // without a user, so there is nobody to refund, and the rejection still goes through
    it("should reject without a refund the order of a user deleted before the rejection locks the user's row", async () => {
      const { id, user, colaId } = await placeBalanceOrder()
      const transactions = await balances.findTransactionsOf(user.id)
      transactionIds.push(...transactions.map((transaction) => transaction.id))
      // deletes the user on a connection of its own, as the admin would, right before the lock
      const poolUsers = new UsersTestRepository(drizzle({ client: pool }))
      // the lock itself acts on the transaction it is given, whichever repository it is called on
      const lockUser = BalanceRepository.prototype.lockUser.bind(balances)
      const lockUserSpy = vi
        .spyOn(BalanceRepository.prototype, 'lockUser')
        .mockImplementationOnce(async (transaction, userId) => {
          await poolUsers.deleteEntry(userId)
          await lockUser(transaction, userId)
        })

      try {
        await repository.updateStatus(
          id,
          OrderStatus.REJECTED,
          nowInSeconds(),
          staff.id,
        )
        expect(lockUserSpy).toHaveBeenCalledWith(expect.anything(), user.id)
      } finally {
        lockUserSpy.mockRestore()
      }

      expect(await repository.findOrder(id)).toMatchObject({
        userId: null,
        status: OrderStatus.REJECTED,
      })
      expect(await transactionsOfOrder(id)).toEqual([
        expect.objectContaining({
          userId: null,
          amount: -600,
          kind: BalanceTransactionKind.PAYMENT,
        }),
      ])
      expect(await catalog.findItemStock(colaId)).toBe(5)
    })

    // Ruling R14: the place finds the payment method on offer without a lock, so the admin can delete one that no
    // order uses yet before the order is stored. The order's foreign key then refuses it, which the place answers like
    // a method that isn't on offer.
    it('should refuse an order whose payment method is deleted after the place found it on offer', async () => {
      const user = await seedUser()
      const paymentMethodId = await seedPaymentMethod()
      const colaId = await seedItem({ stock: 5 })
      // deletes the method on a connection of its own, as the admin would, between the check and the insert
      const poolCatalog = new OrderCatalogTestRepository(
        drizzle({ client: pool }),
      )
      const lockUser = BalanceRepository.prototype.lockUser.bind(balances)
      const lockUserSpy = vi
        .spyOn(BalanceRepository.prototype, 'lockUser')
        .mockImplementationOnce(async (transaction, userId) => {
          await poolCatalog.deletePaymentMethods([paymentMethodId])
          await lockUser(transaction, userId)
        })

      try {
        await expectOrderError(
          repository.place(
            user.id,
            { paymentMethodId, note: '', lines: [item(colaId, 2)] },
            nowInSeconds(),
          ),
          ErrorCodes.orderPaymentMethodUnavailable,
        )
        expect(lockUserSpy).toHaveBeenCalledOnce()
      } finally {
        lockUserSpy.mockRestore()
      }

      expect(await ordersPaidWith(paymentMethodId)).toEqual([])
      expect(await catalog.findItemStock(colaId)).toBe(5)
    })

    // The counter looks the card up before the sale's transaction, which then locks the card's user. A card that went
    // to someone else or was unlinked in between charges nobody: the sale is refused like an unknown card.
    it.each([
      [
        'went to another user',
        PaymentMethodKind.BALANCE,
        async (
          poolBalances: BalanceRepository,
          uid: string,
          otherId: number,
        ) => {
          await poolBalances.linkCard(otherId, uid, nowInSeconds())
        },
      ],
      [
        'went to another user',
        PaymentMethodKind.MANUAL,
        async (
          poolBalances: BalanceRepository,
          uid: string,
          otherId: number,
        ) => {
          await poolBalances.linkCard(otherId, uid, nowInSeconds())
        },
      ],
      ['was unlinked', PaymentMethodKind.BALANCE, async () => undefined],
    ])(
      'should refuse a sale to a card that %s before the sale locked its holder (%s method)',
      async (_, kind, relink) => {
        const paymentMethodId = await seedPaymentMethod({ kind })
        const colaId = await seedItem({ price: 250, stock: 5 })
        const anna = await seedUser()
        const ben = await seedUser()
        await balances.seedTransaction(anna.id, 1000)
        await balances.seedTransaction(ben.id, 1000)
        const uid = uniqueCardUid()
        await balances.linkCard(anna.id, uid, nowInSeconds())
        // moves the card on a connection of its own, as the counter would, right before the lock
        const poolBalances = new BalanceRepository(drizzle({ client: pool }))
        const lockUser = BalanceRepository.prototype.lockUser.bind(balances)
        const lockUserSpy = vi
          .spyOn(BalanceRepository.prototype, 'lockUser')
          .mockImplementationOnce(async (transaction, userId) => {
            await poolBalances.unlinkCard(anna.id)
            await relink(poolBalances, uid, ben.id)
            await lockUser(transaction, userId)
          })

        try {
          await expectOrderError(
            repository.sell(
              staff.id,
              { paymentMethodId, lines: [item(colaId, 1)], cardUid: uid },
              nowInSeconds(),
            ),
            ErrorCodes.orderCardUnknown,
          )
          expect(lockUserSpy).toHaveBeenCalledWith(expect.anything(), anna.id)
        } finally {
          lockUserSpy.mockRestore()
        }

        expect(await ordersPaidWith(paymentMethodId)).toEqual([])
        expect(await balances.balanceOf(anna.id)).toBe(1000)
        expect(await balances.balanceOf(ben.id)).toBe(1000)
        expect(await catalog.findItemStock(colaId)).toBe(5)
      },
    )
  })

  describe('removing the user of an order', () => {
    // The balance order with the 400 left paid out, so the balance check alone would let the user go
    const placeSpentBalanceOrder = async () => {
      const placed = await placeBalanceOrder()
      await balances.seedTransaction(
        placed.user.id,
        -400,
        BalanceTransactionKind.PAYOUT,
      )
      return placed
    }

    // The transactions stay without the user, so afterEach deletes them by id
    const removeUser = async (id: number) => {
      const transactions = await balances.findTransactionsOf(id)
      const result = await usersRepository.remove(id)
      if (result === 'removed') {
        transactionIds.push(
          ...transactions.map((transaction) => transaction.id),
        )
      }
      return result
    }

    it.each([OrderStatus.ORDERED, OrderStatus.READY])(
      'should keep a user whose %s order is paid from the balance',
      async (status) => {
        const { id, user } = await placeSpentBalanceOrder()
        await updateOrder(id, { status })

        expect(await removeUser(user.id)).toBe('hasChargedOrder')
        expect(await usersRepository.findById(user.id)).not.toBeNull()
      },
    )

    it('should remove a user whose balance order is done', async () => {
      const { id, user } = await placeSpentBalanceOrder()
      await updateOrder(id, { status: OrderStatus.DONE })

      expect(await removeUser(user.id)).toBe('removed')
    })

    it('should remove a user whose open order is paid in cash', async () => {
      const { user } = await placeOpenOrder()

      expect(await removeUser(user.id)).toBe('removed')
    })
  })
})

describe('BalanceRepository', () => {
  let drizzleSetup: DrizzleSetup
  let repository: BalanceTestRepository
  let usersRepository: UsersTestRepository
  let permissionGroupsRepository: PermissionGroupsTestRepository
  let permissionGroupId: number
  let pool: Pool
  let poolRepository: BalanceRepository
  let poolDb: MySql2Database

  // Every test works with the users it created and removes them again, with their transactions and cards. The
  // transactions of a user that a test deleted outlive it, so those are removed by id.
  let userIds: number[] = []
  let transactionIds: number[] = []

  const seedUser = async (username?: string) => {
    const user = await usersRepository.seedEntry({
      permissionGroupId,
      ...(username ? { username } : {}),
    })
    userIds.push(user.id)
    return user
  }

  beforeAll(async () => {
    drizzleSetup = await getDrizzleClient()
    repository = new BalanceTestRepository(drizzleSetup.db)
    usersRepository = new UsersTestRepository(drizzleSetup.db)
    permissionGroupsRepository = new PermissionGroupsTestRepository(
      drizzleSetup.db,
    )
    permissionGroupId = (await permissionGroupsRepository.seedEntry()).id

    pool = mysql.createPool({
      host: process.env.TEST_DB_HOST!,
      port: Number(process.env.TEST_DB_PORT),
      user: process.env.TEST_DB_USER!,
      password: process.env.TEST_DB_PASSWORD!,
      database: process.env.TEST_DB_NAME!,
      connectionLimit: 5,
    })
    // opens every connection up front, so the calls of a test start together
    const connections = await Promise.all(
      Array.from({ length: 5 }, () => pool.getConnection()),
    )
    for (const connection of connections) {
      connection.release()
    }
    poolDb = drizzle({ client: pool })
    poolRepository = new BalanceRepository(poolDb)
  })

  afterEach(async () => {
    await repository.deleteTransactionsOf(userIds)
    await repository.deleteTransactions(transactionIds)
    await repository.deleteCardsOf(userIds)
    for (const id of userIds) {
      await usersRepository.deleteEntry(id)
    }
    userIds = []
    transactionIds = []
  })

  afterAll(async () => {
    await pool.end()
    await permissionGroupsRepository.deleteEntry(permissionGroupId)
    await drizzleSetup.stop()
  })

  describe('balanceOf', () => {
    it('should be 0 for a user without transactions and the sum of the transactions otherwise', async () => {
      const user = await seedUser()
      expect(await repository.balanceOf(user.id)).toBe(0)

      await repository.seedTransaction(user.id, 2000)
      await repository.seedTransaction(
        user.id,
        -600,
        BalanceTransactionKind.PAYMENT,
      )

      expect(await repository.balanceOf(user.id)).toBe(1400)
    })

    it('should not count the transactions of another user', async () => {
      const user = await seedUser()
      const otherUser = await seedUser()
      await repository.seedTransaction(otherUser.id, 700)

      expect(await repository.balanceOf(user.id)).toBe(0)
    })
  })

  describe('book', () => {
    it('should store a top-up with the staff user and give the new balance', async () => {
      const user = await seedUser()
      const staff = await seedUser()
      const now = nowInSeconds()

      expect(
        await repository.book(
          user.id,
          BalanceTransactionKind.TOP_UP,
          2000,
          staff.id,
          now,
        ),
      ).toBe(2000)

      expect(await repository.findTransactionsOf(user.id)).toEqual([
        {
          id: expect.any(Number) as number,
          userId: user.id,
          amount: 2000,
          kind: BalanceTransactionKind.TOP_UP,
          orderId: null,
          createdByUserId: staff.id,
          foodRunId: null,
          createdAt: now,
        },
      ])
      expect(await repository.balanceOf(user.id)).toBe(2000)
    })

    it('should store a payout as a negative amount and refuse one above the balance', async () => {
      const user = await seedUser()
      const staff = await seedUser()
      const now = nowInSeconds()
      await repository.book(
        user.id,
        BalanceTransactionKind.TOP_UP,
        2000,
        staff.id,
        now,
      )

      await expectOrderError(
        repository.book(
          user.id,
          BalanceTransactionKind.PAYOUT,
          2001,
          staff.id,
          now,
        ),
        ErrorCodes.orderBalanceInsufficient,
      )
      expect(await repository.balanceOf(user.id)).toBe(2000)
      expect(await repository.findTransactionsOf(user.id)).toHaveLength(1)

      expect(
        await repository.book(
          user.id,
          BalanceTransactionKind.PAYOUT,
          2000,
          staff.id,
          now,
        ),
      ).toBe(0)
      expect(await repository.findTransactionsOf(user.id)).toEqual([
        expect.objectContaining({ amount: 2000 }),
        expect.objectContaining({
          amount: -2000,
          kind: BalanceTransactionKind.PAYOUT,
          createdByUserId: staff.id,
          foodRunId: null,
        }),
      ])
    })

    it('should refuse a user that does not exist', async () => {
      const staff = await seedUser()
      const gone = await usersRepository.seedEntry({ permissionGroupId })
      await usersRepository.deleteEntry(gone.id)

      await expectOrderError(
        repository.book(
          gone.id,
          BalanceTransactionKind.TOP_UP,
          100,
          staff.id,
          nowInSeconds(),
        ),
        ErrorCodes.notFound,
      )
    })

    // The user's row is locked before the balance is read, so the payouts go one after the other
    it('should pay out only once of two payouts at once that the balance covers once, five times', async () => {
      for (let round = 0; round < 5; round++) {
        const user = await seedUser()
        const staff = await seedUser()
        await repository.seedTransaction(user.id, 2000)

        const results = await Promise.allSettled([
          poolRepository.book(
            user.id,
            BalanceTransactionKind.PAYOUT,
            1500,
            staff.id,
            nowInSeconds(),
          ),
          poolRepository.book(
            user.id,
            BalanceTransactionKind.PAYOUT,
            1500,
            staff.id,
            nowInSeconds(),
          ),
        ])

        const outcomes = results.map(outcomeOf)
        expect(outcomes).toHaveLength(2)
        expect(outcomes).toContainEqual({ value: 500 })
        expect(outcomes).toContainEqual({
          refused: ErrorCodes.orderBalanceInsufficient,
        })
        expect(await repository.balanceOf(user.id)).toBe(500)
      }
    })
  })

  describe('lockUser', () => {
    it('should refuse a user that does not exist', async () => {
      const gone = await usersRepository.seedEntry({ permissionGroupId })
      await usersRepository.deleteEntry(gone.id)

      await expectOrderError(
        drizzleSetup.db.transaction((transaction) =>
          repository.lockUser(transaction, gone.id),
        ),
        ErrorCodes.notFound,
      )
    })

    it("should hold a booking back until the transaction that locked the user's row ends", async () => {
      const user = await seedUser()
      const staff = await seedUser()
      let isBooked = false
      const bookings: Promise<number>[] = []

      await drizzleSetup.db.transaction(async (transaction) => {
        await repository.lockUser(transaction, user.id)
        bookings.push(
          poolRepository
            .book(
              user.id,
              BalanceTransactionKind.TOP_UP,
              100,
              staff.id,
              nowInSeconds(),
            )
            .finally(() => {
              isBooked = true
            }),
        )
        await new Promise((resolve) => setTimeout(resolve, 300))
        expect(isBooked).toBe(false)
      })

      expect(await Promise.all(bookings)).toEqual([100])
    })
  })

  describe('linkCard', () => {
    it('should store the normalized uid, and the user is found by it however it is written', async () => {
      const user = await seedUser()
      const now = nowInSeconds()

      await repository.linkCard(user.id, 'a1:b2:c3:d4', now)

      expect(await repository.findCardOf(user.id)).toEqual({
        uid: 'A1B2C3D4',
        userId: user.id,
        linkedAt: now,
      })
      expect(await repository.findUserIdByCard('A1B2C3D4')).toBe(user.id)
      expect(await repository.findUserIdByCard('a1 b2 c3 d4')).toBe(user.id)
    })

    it('should find nobody by an invalid or unknown uid', async () => {
      expect(await repository.findUserIdByCard('zz')).toBeNull()
      expect(await repository.findUserIdByCard('')).toBeNull()
      expect(await repository.findUserIdByCard('0F0F0F0F0F')).toBeNull()
    })

    it("should replace the user's card when a second one is linked", async () => {
      const user = await seedUser()
      await repository.linkCard(user.id, 'a1:b2:c3:d4', nowInSeconds())

      await repository.linkCard(user.id, '04-A2-2B-1C', nowInSeconds())

      expect(await repository.findCardOf(user.id)).toMatchObject({
        uid: '04A22B1C',
      })
      expect(await repository.findUserIdByCard('A1B2C3D4')).toBeNull()
      expect(await repository.findUserIdByCard('04A22B1C')).toBe(user.id)
    })

    it('should change nothing when the same card is linked again', async () => {
      const user = await seedUser()
      const linkedAt = nowInSeconds()
      await repository.linkCard(user.id, 'a1b2c3d4', linkedAt)

      await repository.linkCard(
        user.id,
        'A1:B2:C3:D4',
        new Date(linkedAt.getTime() + 60_000),
      )

      expect(await repository.findCardOf(user.id)).toEqual({
        uid: 'A1B2C3D4',
        userId: user.id,
        linkedAt,
      })
    })

    it("should refuse another user's card and keep both users' cards", async () => {
      const user = await seedUser()
      const otherUser = await seedUser()
      await repository.linkCard(user.id, 'a1b2c3d4', nowInSeconds())
      await repository.linkCard(otherUser.id, '04a22b1c', nowInSeconds())

      await expectOrderError(
        repository.linkCard(otherUser.id, 'A1:B2:C3:D4', nowInSeconds()),
        ErrorCodes.orderCardTaken,
      )

      expect(await repository.findUserIdByCard('A1B2C3D4')).toBe(user.id)
      expect(await repository.findUserIdByCard('04A22B1C')).toBe(otherUser.id)
    })

    it('should refuse an uid that is not hexadecimal or too short', async () => {
      const user = await seedUser()

      await expectOrderError(
        repository.linkCard(user.id, 'zz', nowInSeconds()),
        ErrorCodes.orderCardInvalid,
      )
      await expectOrderError(
        repository.linkCard(user.id, 'abc', nowInSeconds()),
        ErrorCodes.orderCardInvalid,
      )
      expect(await repository.findCardOf(user.id)).toBeNull()
    })

    it('should refuse a user that does not exist', async () => {
      const gone = await usersRepository.seedEntry({ permissionGroupId })
      await usersRepository.deleteEntry(gone.id)

      await expectOrderError(
        repository.linkCard(gone.id, 'a1b2c3d4', nowInSeconds()),
        ErrorCodes.notFound,
      )
      expect(await repository.findUserIdByCard('A1B2C3D4')).toBeNull()
    })

    it('should give a card to only one of two users that link it at once', async () => {
      const user = await seedUser()
      const otherUser = await seedUser()

      const results = await Promise.allSettled([
        poolRepository.linkCard(user.id, 'dd:ee:ff:00', nowInSeconds()),
        poolRepository.linkCard(otherUser.id, 'DDEEFF00', nowInSeconds()),
      ])

      const outcomes = results.map(outcomeOf)
      expect(outcomes).toHaveLength(2)
      expect(outcomes).toContainEqual({ value: undefined })
      expect(outcomes).toContainEqual({ refused: ErrorCodes.orderCardTaken })
      expect([user.id, otherUser.id]).toContain(
        await repository.findUserIdByCard('DDEEFF00'),
      )
    })
  })

  describe('unlinkCard', () => {
    it("should remove the user's card, and say whether there was one", async () => {
      const user = await seedUser()
      await repository.linkCard(user.id, 'a1b2c3d4', nowInSeconds())

      expect(await repository.unlinkCard(user.id)).toBe(true)
      expect(await repository.unlinkCard(user.id)).toBe(false)

      expect(await repository.findUserIdByCard('A1B2C3D4')).toBeNull()
    })
  })

  describe('users', () => {
    it('should delete the card of a deleted user and keep its transactions without the user', async () => {
      const user = await seedUser()
      await repository.linkCard(user.id, 'a1b2c3d4', nowInSeconds())
      const transactionId = await repository.seedTransaction(user.id, 500)
      transactionIds.push(transactionId)

      await usersRepository.deleteEntry(user.id)

      expect(await repository.findUserIdByCard('A1B2C3D4')).toBeNull()
      expect(await repository.findTransaction(transactionId)).toMatchObject({
        id: transactionId,
        userId: null,
        amount: 500,
      })
    })

    it('should keep the transactions a deleted staff user booked, without the staff user', async () => {
      const user = await seedUser()
      const staff = await seedUser()
      await repository.book(
        user.id,
        BalanceTransactionKind.TOP_UP,
        300,
        staff.id,
        nowInSeconds(),
      )

      await usersRepository.deleteEntry(staff.id)

      expect(await repository.findTransactionsOf(user.id)).toEqual([
        expect.objectContaining({ amount: 300, createdByUserId: null }),
      ])
    })
  })

  describe('findOwn', () => {
    it('should give a user without a card and transactions an empty balance', async () => {
      const user = await seedUser()

      expect(await repository.findOwn(user.id)).toEqual({
        balance: 0,
        hasCard: false,
        transactions: [],
        hasMore: false,
      })
    })

    it('should give whether the user has a card, the balance and the transactions', async () => {
      const user = await seedUser()
      await repository.linkCard(user.id, 'a1b2c3d4', nowInSeconds())
      const topUpId = await repository.seedTransaction(user.id, 2000)
      const paymentId = await repository.seedTransaction(
        user.id,
        -600,
        BalanceTransactionKind.PAYMENT,
      )

      expect(await repository.findOwn(user.id)).toEqual({
        balance: 1400,
        hasCard: true,
        transactions: [
          {
            id: paymentId,
            kind: BalanceTransactionKind.PAYMENT,
            amount: -600,
            orderId: null,
            foodRunId: null,
            createdAt: expect.stringMatching(/^\d{4}-\d\d-\d\dT.*Z$/) as string,
          },
          {
            id: topUpId,
            kind: BalanceTransactionKind.TOP_UP,
            amount: 2000,
            orderId: null,
            foodRunId: null,
            createdAt: expect.stringMatching(/^\d{4}-\d\d-\d\dT.*Z$/) as string,
          },
        ],
        hasMore: false,
      })
    })

    it('should give the newest 50 transactions first, the older ones below a cursor, and the balance of all of them', async () => {
      const user = await seedUser()
      const createdAt = new Date('2019-11-22T12:00:00.000Z')
      for (let amount = 1; amount <= 55; amount++) {
        await repository.seedTransaction(
          user.id,
          amount,
          BalanceTransactionKind.TOP_UP,
          null,
          createdAt,
        )
      }

      const own = await repository.findOwn(user.id)
      const older = await repository.findOwn(user.id, own.transactions[49].id)

      expect(own.balance).toBe((55 * 56) / 2)
      expect(own.transactions).toHaveLength(50)
      expect(own.transactions[0].amount).toBe(55)
      expect(own.transactions[49].amount).toBe(6)
      expect(own.hasMore).toBe(true)
      expect(older.balance).toBe(own.balance)
      expect(older.transactions.map(({ amount }) => amount)).toEqual([
        5, 4, 3, 2, 1,
      ])
      expect(older.hasMore).toBe(false)
    })

    it('should page by the time first and the id second, and keep the pages apart when a booking comes in between', async () => {
      const user = await seedUser()
      const at = (minute: number) =>
        new Date(`2019-11-22T12:${String(minute).padStart(2, '0')}:00.000Z`)
      // inserted in an order other than the time's, so the id alone would sort them wrong
      for (let amount = 1; amount <= 51; amount++) {
        await repository.seedTransaction(
          user.id,
          amount,
          BalanceTransactionKind.TOP_UP,
          null,
          at(amount % 2 === 0 ? 30 : 10),
        )
      }
      const latest = await repository.seedTransaction(
        user.id,
        100,
        BalanceTransactionKind.TOP_UP,
        null,
        at(5),
      )

      const first = await repository.findOwn(user.id)
      await repository.seedTransaction(user.id, 200)
      const lastShown = first.transactions.at(-1)
      const second = await repository.findOwn(user.id, lastShown?.id)

      const amounts = [...first.transactions, ...second.transactions].map(
        ({ amount }) => amount,
      )
      const evens = Array.from({ length: 25 }, (_, index) => 50 - 2 * index)
      const odds = Array.from({ length: 26 }, (_, index) => 51 - 2 * index)
      expect(amounts).toEqual([...evens, ...odds, 100])
      expect(first.hasMore).toBe(true)
      expect(second.transactions.map(({ id }) => id)).toEqual([
        expect.any(Number),
        latest,
      ])
      expect(second.hasMore).toBe(false)
    })

    it('should give nothing below a cursor of another user or one that does not exist', async () => {
      const user = await seedUser()
      const other = await seedUser()
      await repository.seedTransaction(user.id, 500)
      const foreignId = await repository.seedTransaction(other.id, 700)

      expect(await repository.findOwn(user.id, foreignId)).toEqual({
        balance: 500,
        hasCard: false,
        transactions: [],
        hasMore: false,
      })
      expect(
        (await repository.findOwn(user.id, foreignId + 1000)).transactions,
      ).toEqual([])
    })
  })

  describe('findAccounts and findAccount', () => {
    it('should give every user with the card and the balance, sorted by username', async () => {
      const prefix = randomUUID()
      const second = await seedUser(`${prefix}-b`)
      const first = await seedUser(`${prefix}-a`)
      await repository.linkCard(first.id, 'a1b2c3d4', nowInSeconds())
      await repository.seedTransaction(first.id, 1000)
      await repository.seedTransaction(
        first.id,
        -250,
        BalanceTransactionKind.PAYMENT,
      )

      const accounts = await repository.findAccounts()

      expect(
        accounts.filter(({ userId }) => [first.id, second.id].includes(userId)),
      ).toEqual([
        {
          userId: first.id,
          username: first.username,
          cardUid: 'A1B2C3D4',
          balance: 750,
        },
        {
          userId: second.id,
          username: second.username,
          cardUid: null,
          balance: 0,
        },
      ])
    })

    it('should give one user with the transactions, and null for a user that does not exist', async () => {
      const user = await seedUser()
      await repository.linkCard(user.id, 'a1b2c3d4', nowInSeconds())
      const transactionId = await repository.seedTransaction(user.id, 900)
      const gone = await usersRepository.seedEntry({ permissionGroupId })
      await usersRepository.deleteEntry(gone.id)

      expect(await repository.findAccount(user.id)).toEqual({
        userId: user.id,
        username: user.username,
        cardUid: 'A1B2C3D4',
        balance: 900,
        transactions: [
          {
            id: transactionId,
            kind: BalanceTransactionKind.TOP_UP,
            amount: 900,
            orderId: null,
            foodRunId: null,
            createdAt: expect.any(String) as string,
          },
        ],
        hasMore: false,
      })
      expect(await repository.findAccount(gone.id)).toBeNull()
    })

    it('should give the transactions of one user below a cursor', async () => {
      const user = await seedUser()
      const olderId = await repository.seedTransaction(user.id, 400)
      const newerId = await repository.seedTransaction(user.id, 600)

      expect(await repository.findAccount(user.id, newerId)).toMatchObject({
        userId: user.id,
        balance: 1000,
        transactions: [{ id: olderId, amount: 400 }],
        hasMore: false,
      })
    })

    it('should list a user who is not active only while their balance holds money', async () => {
      const blocked = await usersRepository.seedEntry({
        permissionGroupId,
        status: UserStatus.BLOCKED,
      })
      const registered = await usersRepository.seedEntry({
        permissionGroupId,
        status: UserStatus.REGISTERED,
      })
      userIds.push(blocked.id, registered.id)
      await repository.seedTransaction(blocked.id, 300)

      const listed = (await repository.findAccounts()).map(
        ({ userId }) => userId,
      )

      expect(listed).toContain(blocked.id)
      expect(listed).not.toContain(registered.id)
    })
  })

  describe('lockUsers', () => {
    // Whether another transaction could take the user's row right now, without waiting for it
    const isFree = async (userId: number) =>
      await poolDb
        .transaction(async (transaction) => {
          await transaction
            .select({ id: usersTable.id })
            .from(usersTable)
            .where(eq(usersTable.id, userId))
            .for('update', { noWait: true })
            .execute()
        })
        .then(
          () => true,
          () => false,
        )

    it('lockUsers locks in ascending order and skips missing ids', async () => {
      const low = await seedUser()
      const high = await seedUser()

      // One transaction holds the higher row, so a lock in ascending order takes the lower one and then waits
      const { promise: highHeld, resolve: releaseHigh } =
        Promise.withResolvers<unknown>()
      const { promise: isHighLocked, resolve: highLocked } =
        Promise.withResolvers<unknown>()
      const holder = poolDb.transaction(async (transaction) => {
        await transaction
          .select({ id: usersTable.id })
          .from(usersTable)
          .where(eq(usersTable.id, high.id))
          .for('update')
          .execute()
        highLocked(null)
        await highHeld
      })
      await isHighLocked

      const locker = poolDb.transaction(async (transaction) => {
        await repository.lockUsers(transaction, [
          high.id,
          2_000_000_000,
          low.id,
        ])
      })

      let isLowTaken = false
      for (let attempt = 0; attempt < 100 && !isLowTaken; attempt++) {
        isLowTaken = !(await isFree(low.id))
      }
      releaseHigh(null)
      await holder
      await locker

      expect(isLowTaken).toBe(true)
      expect(await isFree(low.id)).toBe(true)
      expect(await isFree(high.id)).toBe(true)
    })
  })
})

// totals() sums every transaction of the database, and the specs of the other files write transactions while these run,
// so the tests take their totals before and after in a database of their own. It is dropped afterwards, so they leave
// their rows behind.
describe('BalanceRepository totals', () => {
  let isolated: IsolatedDatabase
  let repository: BalanceTestRepository
  let usersRepository: UsersTestRepository
  let permissionGroupId: number

  const seedUser = async () =>
    await usersRepository.seedEntry({ permissionGroupId })

  beforeAll(async () => {
    isolated = await createIsolatedDatabase()
    repository = new BalanceTestRepository(isolated.db)
    usersRepository = new UsersTestRepository(isolated.db)
    permissionGroupId = (
      await new PermissionGroupsTestRepository(isolated.db).seedEntry()
    ).id
  }, ISOLATED_DATABASE_TIMEOUT)

  afterAll(async () => {
    await isolated.stop()
  })

  it('should grow by the top-ups, payouts, payments and refunds of the test', async () => {
    const user = await seedUser()
    const staff = await seedUser()
    const before = await repository.totals()

    await repository.book(
      user.id,
      BalanceTransactionKind.TOP_UP,
      3000,
      staff.id,
      nowInSeconds(),
    )
    await repository.book(
      user.id,
      BalanceTransactionKind.PAYOUT,
      1000,
      staff.id,
      nowInSeconds(),
    )
    await repository.seedTransaction(
      user.id,
      -500,
      BalanceTransactionKind.PAYMENT,
    )
    await repository.seedTransaction(
      user.id,
      200,
      BalanceTransactionKind.REFUND,
    )
    const after = await repository.totals()

    // spent is what the payments took without the refunds; outstanding is what the users still hold
    expect({
      topUps: after.topUps - before.topUps,
      payouts: after.payouts - before.payouts,
      spent: after.spent - before.spent,
      outstanding: after.outstanding - before.outstanding,
    }).toEqual({ topUps: 3000, payouts: 1000, spent: 300, outstanding: 1700 })
  })

  it('should stay the same through a sent and a canceled food run', async () => {
    const host = await seedUser()
    const payer = await seedUser()
    await repository.seedTransaction(payer.id, 3000)
    const foodRuns = new FoodRunsTestRepository(isolated.db)
    const now = nowInSeconds()
    const { id } = await foodRuns.create(
      host.id,
      {
        title: `Food run ${randomUUID().slice(0, 8)}`,
        description: '',
        deadline: new Date(now.getTime() + 3_600_000).toISOString(),
        menu: [{ name: 'Pizza', price: 950 }],
      },
      now,
    )
    try {
      const [pizza] = await foodRuns.findMenu(id)
      await foodRuns.setOwnLines(
        id,
        payer.id,
        {
          payment: FoodRunPayment.BALANCE,
          lines: [{ menuItemId: pizza.id, quantity: 2, note: '' }],
        },
        now,
      )
      const before = await repository.totals()

      await foodRuns.send(id, host.id, now)
      const sent = await repository.totals()
      await foodRuns.cancel(id, host.id, now)
      const canceled = await repository.totals()

      // the payment and the credit move money between two users, so the report sees no spending and no new money
      for (const after of [sent, canceled]) {
        expect({
          topUps: after.topUps - before.topUps,
          payouts: after.payouts - before.payouts,
          spent: after.spent - before.spent,
          outstanding: after.outstanding - before.outstanding,
          debt: after.debt - before.debt,
        }).toEqual({
          topUps: 0,
          payouts: 0,
          spent: 0,
          outstanding: 0,
          debt: 0,
        })
      }
    } finally {
      await foodRuns.deleteTransactionsOfRuns([id])
      await foodRuns.deleteRuns([id])
    }
  })

  // A canceled food run can leave its host below 0, which must not cancel out what another user holds
  it('should count what the users hold and what they owe apart', async () => {
    const holder = await seedUser()
    const debtor = await seedUser()
    const before = await repository.totals()

    await repository.seedTransaction(holder.id, 2200)
    await repository.seedTransaction(
      debtor.id,
      -2200,
      BalanceTransactionKind.FOOD_RUN_REFUND,
    )
    const after = await repository.totals()

    expect({
      outstanding: after.outstanding - before.outstanding,
      debt: after.debt - before.debt,
    }).toEqual({ outstanding: 2200, debt: 2200 })
  })

  it('should not count the transactions of a deleted user as outstanding', async () => {
    const user = await seedUser()
    const before = await repository.totals()
    await repository.seedTransaction(user.id, 800)

    await usersRepository.deleteEntry(user.id)
    const after = await repository.totals()

    expect({
      topUps: after.topUps - before.topUps,
      outstanding: after.outstanding - before.outstanding,
    }).toEqual({ topUps: 800, outstanding: 0 })
  })
})

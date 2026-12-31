import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import FoodRunRepository from './FoodRuns'
import FoodRunsTestRepository from '~/tests/db/repositories/FoodRunsTest'
import BalanceTestRepository from '~/tests/db/repositories/BalanceTest'
import RestaurantsTestRepository from '~/tests/db/repositories/RestaurantsTest'
import UsersTestRepository from '~/tests/db/repositories/UsersTest'
import PermissionGroupsTestRepository from '~/tests/db/repositories/PermissionGroupsTest'
import createIsolatedDatabase, {
  ISOLATED_DATABASE_TIMEOUT,
  type IsolatedDatabase,
} from '~/tests/setup/createIsolatedDatabase'
import FoodRunError from '~/src/services/foodRuns/FoodRunError'
import { ErrorCodes } from '~/src/fastify/errors/customErrors'
import { BalanceTransactionKind } from '@repo/shared/src/api/general/orders/orderTypes'
import {
  FoodRunPayment,
  FoodRunStatus,
} from '@repo/shared/src/api/general/foodRuns/foodRunTypes'

// The deadline column has no fractions, so every time of these tests has whole seconds
const NOW = new Date('2026-11-24T18:00:00Z')
const DEADLINE = '2026-11-24T19:00:00.000Z'
const AFTER_DEADLINE = new Date('2026-11-24T19:00:00Z')
const SENT_AT = new Date('2026-11-24T19:05:00Z')
const LATER = new Date('2026-11-24T20:00:00Z')
const ROUNDS = 20

const PIZZA = { name: 'Pizza', price: 950 }
const COLA = { name: 'Cola', price: 300 }
const SALAD = { name: 'Salad', price: 800 }

// The code of a FoodRunError, the message of anything else, so a failed expectation shows what went wrong
const reasonOf = (reason: unknown) =>
  reason instanceof FoodRunError ? reason.code : String(reason)

const outcomeOf = (result: PromiseSettledResult<unknown>) =>
  result.status === 'fulfilled' ? 'done' : reasonOf(result.reason)

const expectFoodRunError = async (
  promise: Promise<unknown>,
  code: ErrorCodes,
) => {
  const error = await promise.then(
    () => null,
    (reason: unknown) => reason,
  )
  expect(reasonOf(error)).toBe(code)
}

const sumOf = (amounts: number[]) =>
  amounts.reduce((sum, amount) => sum + amount, 0)

describe('FoodRunRepository', () => {
  // The bookings of these tests would change the balance totals other specs compare, so they run on their own database
  let isolated: IsolatedDatabase
  let repository: FoodRunsTestRepository
  let balances: BalanceTestRepository
  let usersRepository: UsersTestRepository
  let permissionGroupsRepository: PermissionGroupsTestRepository
  let permissionGroupId: number
  // Each on a connection of its own, for the calls a test makes at once
  let first: FoodRunRepository
  let second: FoodRunRepository
  let third: FoodRunRepository

  let runIds: number[] = []
  let userIds: number[] = []

  const seedUser = async (nickname: string | null = null) => {
    const user = await usersRepository.seedEntry({
      permissionGroupId,
      nickname,
    })
    userIds.push(user.id)
    return user
  }

  const seedRun = async (hostUserId: number, menu = [PIZZA, COLA, SALAD]) => {
    const { id } = await repository.create(
      hostUserId,
      {
        title: 'Pizza night',
        description: 'From the corner',
        deadline: DEADLINE,
        menu,
      },
      NOW,
    )
    runIds.push(id)
    const items = await repository.findMenu(id)
    return { id, items }
  }

  const lines = (...entries: [number, number][]) =>
    entries.map(([menuItemId, quantity]) => ({
      menuItemId,
      quantity,
      note: '',
    }))

  // Marks a share paid as the host's page would, with the payment and the share the run shows at that moment
  const markPaid = async (id: number, userId: number, paid: boolean) => {
    const person = (await repository.get(id))?.people.find(
      (entry) => entry.userId === userId,
    )
    await repository.setPaid(
      id,
      userId,
      {
        paid,
        payment: person?.payment ?? FoodRunPayment.CASH,
        share: person?.share ?? 0,
      },
      LATER,
    )
  }

  // The host with a pizza of their own, A paying 2 pizzas and a cola (2200) and B a salad (800) from the balance, and
  // C a cola in cash
  const seedSentScenario = async () => {
    const host = await seedUser()
    const a = await seedUser()
    const b = await seedUser()
    const c = await seedUser()
    await balances.seedTransaction(a.id, 5000)
    await balances.seedTransaction(b.id, 800)
    await balances.seedTransaction(c.id, 10000)
    const { id, items } = await seedRun(host.id)
    const [pizza, cola, salad] = items
    await repository.setOwnLines(
      id,
      host.id,
      { payment: FoodRunPayment.BALANCE, lines: lines([pizza.id, 1]) },
      NOW,
    )
    await repository.setOwnLines(
      id,
      a.id,
      {
        payment: FoodRunPayment.BALANCE,
        lines: lines([pizza.id, 2], [cola.id, 1]),
      },
      NOW,
    )
    await repository.setOwnLines(
      id,
      b.id,
      { payment: FoodRunPayment.BALANCE, lines: lines([salad.id, 1]) },
      NOW,
    )
    await repository.setOwnLines(
      id,
      c.id,
      { payment: FoodRunPayment.CASH, lines: lines([cola.id, 1]) },
      NOW,
    )
    return { id, items, host, a, b, c }
  }

  beforeAll(async () => {
    isolated = await createIsolatedDatabase()
    repository = new FoodRunsTestRepository(isolated.db)
    balances = new BalanceTestRepository(isolated.db)
    usersRepository = new UsersTestRepository(isolated.db)
    permissionGroupsRepository = new PermissionGroupsTestRepository(isolated.db)
    permissionGroupId = (await permissionGroupsRepository.seedEntry()).id
    first = new FoodRunRepository(await isolated.connect())
    second = new FoodRunRepository(await isolated.connect())
    third = new FoodRunRepository(await isolated.connect())
  }, ISOLATED_DATABASE_TIMEOUT)

  afterEach(async () => {
    await repository.deleteTransactionsOfRuns(runIds)
    await balances.deleteTransactionsOf(userIds)
    await repository.deleteRuns(runIds)
    for (const id of userIds) {
      await usersRepository.deleteEntry(id)
    }
    runIds = []
    userIds = []
  })

  afterAll(async () => {
    await isolated.stop()
  })

  it('creates a run with its menu', async () => {
    const host = await seedUser('Hosty')
    const { id, items } = await seedRun(host.id, [PIZZA, COLA])

    expect(await repository.findRun(id)).toEqual({
      id,
      title: 'Pizza night',
      description: 'From the corner',
      hostUserId: host.id,
      restaurantId: null,
      deadline: new Date(DEADLINE),
      status: FoodRunStatus.OPEN,
      createdAt: NOW,
      orderedAt: null,
      deliveredAt: null,
    })
    expect(items.map(({ name, price }) => ({ name, price }))).toEqual([
      PIZZA,
      COLA,
    ])
    expect(await repository.get(id)).toEqual({
      id,
      title: 'Pizza night',
      description: 'From the corner',
      deadline: DEADLINE,
      status: FoodRunStatus.OPEN,
      host: { id: host.id, displayName: 'Hosty' },
      restaurant: null,
      orderedAt: null,
      deliveredAt: null,
      menu: items.map(({ id: itemId, name, price }) => ({
        id: itemId,
        name,
        price,
        addedByUserId: null,
      })),
      people: [],
      itemTotals: [],
      total: 0,
    })
  })

  describe('restaurant', () => {
    const create = (hostUserId: number, restaurantId: number) =>
      repository.create(
        hostUserId,
        {
          title: 'Pizza night',
          description: '',
          deadline: DEADLINE,
          menu: [PIZZA],
          restaurantId,
        },
        NOW,
      )

    it('should store the restaurant the run starts from and show its name and phone', async () => {
      const restaurants = new RestaurantsTestRepository(isolated.db)
      const host = await seedUser()
      const restaurantId = await restaurants.seedEntry({
        name: 'Roma',
        phone: '0123',
      })

      const { id } = await create(host.id, restaurantId)
      runIds.push(id)

      expect((await repository.findRun(id))?.restaurantId).toBe(restaurantId)
      expect((await repository.get(id))?.restaurant).toEqual({
        id: restaurantId,
        name: 'Roma',
        phone: '0123',
      })
      await restaurants.remove(restaurantId)
    })

    it('should show no restaurant after it was deleted', async () => {
      const restaurants = new RestaurantsTestRepository(isolated.db)
      const host = await seedUser()
      const restaurantId = await restaurants.seedEntry({ name: 'Zorba' })
      const { id } = await create(host.id, restaurantId)
      runIds.push(id)

      await restaurants.remove(restaurantId)

      expect((await repository.get(id))?.restaurant).toBeNull()
    })

    it('should refuse a restaurant that does not exist', async () => {
      const restaurants = new RestaurantsTestRepository(isolated.db)
      const host = await seedUser()
      const restaurantId = await restaurants.seedEntry({ name: 'Gone' })
      await restaurants.remove(restaurantId)

      await expectFoodRunError(
        create(host.id, restaurantId),
        ErrorCodes.restaurantUnknown,
      )
    })
  })

  it('should return the menu with addedByUserId null for the dishes of the host', async () => {
    const host = await seedUser('Hosty')
    const { id } = await seedRun(host.id, [
      { name: 'Margherita', price: 750 },
      { name: 'Salami', price: 900 },
    ])

    const run = await repository.get(id)

    expect(run?.menu).toEqual([
      {
        id: expect.any(Number) as number,
        name: 'Margherita',
        price: 750,
        addedByUserId: null,
      },
      {
        id: expect.any(Number) as number,
        name: 'Salami',
        price: 900,
        addedByUserId: null,
      },
    ])
  })

  it('ignores an id sent along with a menu item or a line', async () => {
    const host = await seedUser()
    const user = await seedUser()
    const taker = await seedRun(host.id, [PIZZA])
    const [pizza] = taker.items
    await repository.setOwnLines(
      taker.id,
      user.id,
      { payment: FoodRunPayment.CASH, lines: lines([pizza.id, 1]) },
      NOW,
    )
    const [taken] = await repository.findLines(taker.id)

    // the nested objects of the bodies aren't closed, so a client can send an id the insert must not take
    const run = await seedRun(host.id, [
      { ...COLA, id: pizza.id } as typeof COLA,
    ])
    const [cola] = run.items
    const lineWithId = {
      id: taken.id,
      menuItemId: cola.id,
      quantity: 2,
      note: '',
    }
    await repository.setOwnLines(
      run.id,
      user.id,
      { payment: FoodRunPayment.CASH, lines: [lineWithId] },
      NOW,
    )

    expect(cola).toEqual({
      ...COLA,
      id: expect.any(Number) as number,
      foodRunId: run.id,
      addedByUserId: null,
    })
    expect(cola.id).not.toBe(pizza.id)
    const [line] = await repository.findLines(run.id)
    expect(line.id).not.toBe(taken.id)
    expect(line).toMatchObject({ menuItemId: cola.id, quantity: 2 })
  })

  it('refuses a deadline in the past on create', async () => {
    const host = await seedUser()

    await expectFoodRunError(
      repository.create(
        host.id,
        { title: 'Late', description: '', deadline: DEADLINE, menu: [PIZZA] },
        AFTER_DEADLINE,
      ),
      ErrorCodes.foodRunDeadlinePast,
    )
  })

  it('replaces the own lines and leaves the run on an empty list', async () => {
    const host = await seedUser()
    const user = await seedUser()
    const { id, items } = await seedRun(host.id)
    const [pizza, cola] = items

    await repository.setOwnLines(
      id,
      user.id,
      { payment: FoodRunPayment.BALANCE, lines: lines([pizza.id, 1]) },
      NOW,
    )
    await repository.setOwnLines(
      id,
      user.id,
      {
        payment: FoodRunPayment.CASH,
        lines: [{ menuItemId: cola.id, quantity: 3, note: 'cold' }],
      },
      NOW,
    )

    expect(await repository.findParticipants(id)).toEqual([
      {
        foodRunId: id,
        userId: user.id,
        payment: FoodRunPayment.CASH,
        paidAt: null,
        chargedAmount: null,
      },
    ])
    expect(await repository.findLines(id)).toEqual([
      {
        id: expect.any(Number) as number,
        foodRunId: id,
        userId: user.id,
        menuItemId: cola.id,
        quantity: 3,
        note: 'cold',
      },
    ])

    await repository.setOwnLines(
      id,
      user.id,
      { payment: FoodRunPayment.CASH, lines: [] },
      NOW,
    )

    expect(await repository.findParticipants(id)).toEqual([])
    expect(await repository.findLines(id)).toEqual([])
  })

  it('refuses lines after the deadline', async () => {
    const host = await seedUser()
    const user = await seedUser()
    const { id, items } = await seedRun(host.id)

    await expectFoodRunError(
      repository.setOwnLines(
        id,
        user.id,
        { payment: FoodRunPayment.CASH, lines: lines([items[0].id, 1]) },
        AFTER_DEADLINE,
      ),
      ErrorCodes.foodRunNotOpen,
    )
    expect(await repository.findParticipants(id)).toEqual([])
  })

  it('refuses a menu item of another run', async () => {
    const host = await seedUser()
    const user = await seedUser()
    const { id } = await seedRun(host.id)
    const other = await seedRun(host.id)

    await expectFoodRunError(
      repository.setOwnLines(
        id,
        user.id,
        { payment: FoodRunPayment.CASH, lines: lines([other.items[0].id, 1]) },
        NOW,
      ),
      ErrorCodes.foodRunMenuItemUnknown,
    )
    await expectFoodRunError(
      repository.edit(id, {
        title: 'Pizza night',
        description: '',
        deadline: DEADLINE,
        addedMenuItems: [],
        changedMenuItems: [{ id: other.items[0].id, ...PIZZA }],
        removedMenuItemIds: [],
      }),
      ErrorCodes.foodRunMenuItemUnknown,
    )
    expect(await repository.findParticipants(id)).toEqual([])
  })

  it('refuses removing a menu item in use', async () => {
    const host = await seedUser()
    const user = await seedUser()
    const { id, items } = await seedRun(host.id)
    const [pizza, cola, salad] = items
    await repository.setOwnLines(
      id,
      user.id,
      { payment: FoodRunPayment.CASH, lines: lines([pizza.id, 1]) },
      NOW,
    )

    await expectFoodRunError(
      repository.edit(id, {
        title: 'Pizza night',
        description: '',
        deadline: DEADLINE,
        addedMenuItems: [],
        changedMenuItems: [],
        removedMenuItemIds: [pizza.id],
      }),
      ErrorCodes.foodRunMenuItemInUse,
    )
    expect(await repository.findMenu(id)).toEqual(items)

    // A removed item nobody ordered goes, a changed one changes, a new one comes
    await repository.edit(id, {
      title: 'Pizza night',
      description: '',
      deadline: DEADLINE,
      addedMenuItems: [{ name: 'Water', price: 100 }],
      changedMenuItems: [{ id: pizza.id, name: 'Pizza XL', price: 1200 }],
      removedMenuItemIds: [cola.id, salad.id],
    })
    expect(
      (await repository.findMenu(id)).map(({ id: itemId, name, price }) => ({
        id: itemId,
        name,
        price,
      })),
    ).toEqual([
      { id: pizza.id, name: 'Pizza XL', price: 1200 },
      { id: expect.any(Number) as number, name: 'Water', price: 100 },
    ])
  })

  it('keeps a cash paid mark on a changed note and refuses any other change of the paid share', async () => {
    const host = await seedUser()
    const user = await seedUser()
    const { id, items } = await seedRun(host.id)
    const [pizza, cola] = items
    const own = async () =>
      (await repository.get(id))?.people.find(
        (person) => person.userId === user.id,
      )
    const cash = (entries: [number, number][]) => ({
      payment: FoodRunPayment.CASH,
      lines: lines(...entries),
    })
    await repository.setOwnLines(id, user.id, cash([[pizza.id, 1]]), NOW)
    await markPaid(id, user.id, true)

    // Only a note changed, so the share and the paid mark stay
    await repository.setOwnLines(
      id,
      user.id,
      {
        payment: FoodRunPayment.CASH,
        lines: [{ menuItemId: pizza.id, quantity: 1, note: 'extra cheese' }],
      },
      NOW,
    )
    expect((await own())?.paidAt).toEqual(LATER.toISOString())

    // More dishes, a switch to the balance (which send would charge on top of the cash) and leaving the run would each
    // drop the only record of the cash the host holds
    await expectFoodRunError(
      repository.setOwnLines(
        id,
        user.id,
        cash([
          [pizza.id, 1],
          [cola.id, 1],
        ]),
        NOW,
      ),
      ErrorCodes.foodRunSharePaid,
    )
    await expectFoodRunError(
      repository.setOwnLines(
        id,
        user.id,
        { payment: FoodRunPayment.BALANCE, lines: lines([pizza.id, 1]) },
        NOW,
      ),
      ErrorCodes.foodRunSharePaid,
    )
    await expectFoodRunError(
      repository.setOwnLines(id, user.id, cash([]), NOW),
      ErrorCodes.foodRunSharePaid,
    )
    expect(await own()).toMatchObject({
      payment: FoodRunPayment.CASH,
      paidAt: LATER.toISOString(),
      lines: [
        expect.objectContaining({
          menuItemId: pizza.id,
          quantity: 1,
          note: 'extra cheese',
        }) as unknown,
      ],
    })

    // Once the mark is cleared, the share changes again
    await markPaid(id, user.id, false)
    await repository.setOwnLines(id, user.id, cash([]), NOW)
    expect(await own()).toBeUndefined()
  })

  it('edit clears the paid mark of whoever ordered a dish whose price changed', async () => {
    const host = await seedUser()
    const pizzaEater = await seedUser()
    const colaDrinker = await seedUser()
    const { id, items } = await seedRun(host.id)
    const [pizza, cola] = items
    await repository.setOwnLines(
      id,
      pizzaEater.id,
      { payment: FoodRunPayment.CASH, lines: lines([pizza.id, 1]) },
      NOW,
    )
    await repository.setOwnLines(
      id,
      colaDrinker.id,
      { payment: FoodRunPayment.CASH, lines: lines([cola.id, 1]) },
      NOW,
    )
    await markPaid(id, pizzaEater.id, true)
    await markPaid(id, colaDrinker.id, true)

    const repriced = await repository.edit(id, {
      title: 'Pizza night',
      description: '',
      deadline: DEADLINE,
      addedMenuItems: [],
      changedMenuItems: [
        { id: pizza.id, price: pizza.price + 100 },
        { id: cola.id, name: 'Cola zero' },
      ],
      removedMenuItemIds: [],
    })

    expect(repriced).toEqual([pizzaEater.id])
    const participants = await repository.findParticipants(id)
    expect(
      participants.find((p) => p.userId === pizzaEater.id)?.paidAt,
    ).toBeNull()
    expect(
      participants.find((p) => p.userId === colaDrinker.id)?.paidAt,
    ).toEqual(LATER)
  })

  it('edit with a past deadline closes the run early', async () => {
    const host = await seedUser()
    const user = await seedUser()
    const { id, items } = await seedRun(host.id)

    await repository.edit(id, {
      title: 'Closed early',
      description: 'Now',
      deadline: '2026-11-24T17:00:00.000Z',
      addedMenuItems: [],
      changedMenuItems: [],
      removedMenuItemIds: [],
    })
    expect(await repository.findMenu(id)).toEqual(items)

    expect(await repository.findRun(id)).toMatchObject({
      title: 'Closed early',
      description: 'Now',
      deadline: new Date('2026-11-24T17:00:00Z'),
      status: FoodRunStatus.OPEN,
    })
    await expectFoodRunError(
      repository.setOwnLines(
        id,
        user.id,
        { payment: FoodRunPayment.CASH, lines: lines([items[0].id, 1]) },
        NOW,
      ),
      ErrorCodes.foodRunNotOpen,
    )
  })

  it('send charges balance payers and credits the host in one transaction', async () => {
    const { id, host, a, b, c } = await seedSentScenario()

    const result = await repository.send(id, host.id, SENT_AT)

    expect(result).toEqual({
      cash: [host.id, c.id],
      participantIds: [host.id, a.id, b.id, c.id],
      bookings: [
        { userId: a.id, amount: -2200, balance: { from: 5000, to: 2800 } },
        { userId: b.id, amount: -800, balance: { from: 800, to: 0 } },
        { userId: host.id, amount: 3000, balance: { from: 0, to: 3000 } },
      ],
    })
    expect(await repository.findTransactionsOfRun(id)).toEqual([
      {
        id: expect.any(Number) as number,
        userId: a.id,
        amount: -2200,
        kind: BalanceTransactionKind.FOOD_RUN_PAYMENT,
        orderId: null,
        foodRunId: id,
        createdByUserId: host.id,
        createdAt: SENT_AT,
      },
      {
        id: expect.any(Number) as number,
        userId: b.id,
        amount: -800,
        kind: BalanceTransactionKind.FOOD_RUN_PAYMENT,
        orderId: null,
        foodRunId: id,
        createdByUserId: host.id,
        createdAt: SENT_AT,
      },
      {
        id: expect.any(Number) as number,
        userId: host.id,
        amount: 3000,
        kind: BalanceTransactionKind.FOOD_RUN_CREDIT,
        orderId: null,
        foodRunId: id,
        createdByUserId: host.id,
        createdAt: SENT_AT,
      },
    ])
    // the balance history names the run, so the attendee finds it from there
    expect((await balances.findOwn(a.id)).transactions).toContainEqual(
      expect.objectContaining({
        kind: BalanceTransactionKind.FOOD_RUN_PAYMENT,
        amount: -2200,
        foodRunId: id,
      }),
    )
    expect(
      (await repository.findParticipants(id)).map(
        ({ userId, chargedAmount }) => ({ userId, chargedAmount }),
      ),
    ).toEqual([
      { userId: host.id, chargedAmount: null },
      { userId: a.id, chargedAmount: 2200 },
      { userId: b.id, chargedAmount: 800 },
      { userId: c.id, chargedAmount: null },
    ])
    expect(await repository.findRun(id)).toMatchObject({
      status: FoodRunStatus.ORDERED,
      orderedAt: SENT_AT,
    })

    const run = await repository.get(id)
    expect(
      run?.people.map(({ userId, share, chargedAmount }) => ({
        userId,
        share,
        chargedAmount,
      })),
    ).toEqual(
      expect.arrayContaining([
        { userId: host.id, share: 950, chargedAmount: 0 },
        { userId: a.id, share: 2200, chargedAmount: 2200 },
        { userId: b.id, share: 800, chargedAmount: 800 },
        { userId: c.id, share: 300, chargedAmount: 0 },
      ]),
    )
    expect(run?.total).toBe(4250)

    // a second send finds the run ordered
    await expectFoodRunError(
      repository.send(id, host.id, LATER),
      ErrorCodes.foodRunStatusInvalid,
    )
  })

  it('send lets a balance payer the balance does not cover pay cash', async () => {
    const host = await seedUser()
    const short = await seedUser()
    const covered = await seedUser()
    await balances.seedTransaction(short.id, 900)
    await balances.seedTransaction(covered.id, 950)
    const { id, items } = await seedRun(host.id)
    const [pizza] = items
    for (const userId of [short.id, covered.id]) {
      await repository.setOwnLines(
        id,
        userId,
        { payment: FoodRunPayment.BALANCE, lines: lines([pizza.id, 1]) },
        NOW,
      )
    }

    const result = await repository.send(id, host.id, SENT_AT)

    expect(result).toEqual({
      cash: [short.id],
      participantIds: [short.id, covered.id],
      bookings: [
        { userId: covered.id, amount: -950, balance: { from: 950, to: 0 } },
        { userId: host.id, amount: 950, balance: { from: 0, to: 950 } },
      ],
    })
    expect(await balances.balanceOf(short.id)).toBe(900)
    expect(
      (await repository.findParticipants(id)).map(
        ({ userId, chargedAmount }) => ({ userId, chargedAmount }),
      ),
    ).toEqual([
      { userId: short.id, chargedAmount: null },
      { userId: covered.id, chargedAmount: 950 },
    ])
  })

  // Without a host there is nobody to credit, so the run is sent with everyone paying cash and nothing booked
  it('send of a run whose host was deleted books nothing and lets everyone pay cash', async () => {
    const { id, host, a, b, c } = await seedSentScenario()
    const staff = await seedUser()
    await usersRepository.deleteEntry(host.id)

    const result = await repository.send(id, staff.id, SENT_AT)

    expect(result).toEqual({
      cash: [a.id, b.id, c.id],
      participantIds: [a.id, b.id, c.id],
      bookings: [],
    })
    expect(await repository.findTransactionsOfRun(id)).toEqual([])
    expect(await balances.balanceOf(a.id)).toBe(5000)
    expect(await balances.balanceOf(b.id)).toBe(800)
    expect(await repository.findRun(id)).toMatchObject({
      hostUserId: null,
      status: FoodRunStatus.ORDERED,
      orderedAt: SENT_AT,
    })
  })

  it('send refuses an empty run', async () => {
    const host = await seedUser()
    const { id } = await seedRun(host.id)

    await expectFoodRunError(
      repository.send(id, host.id, SENT_AT),
      ErrorCodes.foodRunEmpty,
    )
    expect(await repository.findRun(id)).toMatchObject({
      status: FoodRunStatus.OPEN,
    })
  })

  it('a line change racing the send is either charged or refused', async () => {
    const host = await seedUser()
    const a = await seedUser()
    const b = await seedUser()
    await balances.seedTransaction(a.id, 1_000_000)
    await balances.seedTransaction(b.id, 1_000_000)

    for (let round = 0; round < ROUNDS; round++) {
      const { id, items } = await seedRun(host.id)
      const [pizza, cola] = items
      await repository.setOwnLines(
        id,
        a.id,
        { payment: FoodRunPayment.BALANCE, lines: lines([pizza.id, 1]) },
        NOW,
      )

      // A changes the lines, B joins, and the host sends, all at once
      const results = await Promise.allSettled([
        first.send(id, host.id, NOW),
        second.setOwnLines(
          id,
          a.id,
          { payment: FoodRunPayment.BALANCE, lines: lines([pizza.id, 2]) },
          NOW,
        ),
        third.setOwnLines(
          id,
          b.id,
          { payment: FoodRunPayment.BALANCE, lines: lines([cola.id, 1]) },
          NOW,
        ),
      ])
      const [send, ...changes] = results.map(outcomeOf)
      expect(send).toBe('done')
      for (const change of changes) {
        expect(['done', ErrorCodes.foodRunNotOpen]).toContain(change)
      }

      // every balance payer of the ordered run was charged their share of the lines it holds
      const run = await repository.get(id)
      const payers = run!.people.filter(
        (person) => person.payment === FoodRunPayment.BALANCE,
      )
      for (const person of payers) {
        expect(person.chargedAmount).toBe(person.share)
      }
      const transactions = await repository.findTransactionsOfRun(id)
      const charges = transactions.filter(
        (transaction) =>
          transaction.kind === BalanceTransactionKind.FOOD_RUN_PAYMENT,
      )
      expect(-sumOf(charges.map((charge) => charge.amount))).toBe(
        sumOf(payers.map((person) => person.share)),
      )
      expect(sumOf(transactions.map((transaction) => transaction.amount))).toBe(
        0,
      )
    }
  })

  it('setPaid refuses a participant charged by balance', async () => {
    const { id, host, a, c } = await seedSentScenario()
    await repository.send(id, host.id, SENT_AT)

    await expectFoodRunError(
      markPaid(id, a.id, true),
      ErrorCodes.foodRunPaidByBalance,
    )
    await markPaid(id, c.id, true)
    expect(
      (await repository.findParticipants(id)).find(
        (participant) => participant.userId === c.id,
      )?.paidAt,
    ).toEqual(LATER)

    await markPaid(id, c.id, false)
    expect(
      (await repository.findParticipants(id)).find(
        (participant) => participant.userId === c.id,
      )?.paidAt,
    ).toBeNull()

    const stranger = await seedUser()
    await expectFoodRunError(
      markPaid(id, stranger.id, true),
      ErrorCodes.notFound,
    )
  })

  it('setPaid refuses a mark for a payment or a share the host did not see', async () => {
    const host = await seedUser()
    const user = await seedUser()
    const { id, items } = await seedRun(host.id)
    const [pizza] = items
    await repository.setOwnLines(
      id,
      user.id,
      { payment: FoodRunPayment.CASH, lines: lines([pizza.id, 2]) },
      NOW,
    )
    const paidAt = async () =>
      (await repository.findParticipants(id))[0]?.paidAt ?? null

    await expectFoodRunError(
      repository.setPaid(
        id,
        user.id,
        { paid: true, payment: FoodRunPayment.CASH, share: pizza.price },
        LATER,
      ),
      ErrorCodes.foodRunShareChanged,
    )
    await expectFoodRunError(
      repository.setPaid(
        id,
        user.id,
        {
          paid: true,
          payment: FoodRunPayment.BALANCE,
          share: 2 * pizza.price,
        },
        LATER,
      ),
      ErrorCodes.foodRunShareChanged,
    )
    expect(await paidAt()).toBeNull()
  })

  it('setPaid refuses a paid mark on a balance payer of an open run', async () => {
    const host = await seedUser()
    const user = await seedUser()
    const { id, items } = await seedRun(host.id)
    const [pizza] = items
    await repository.setOwnLines(
      id,
      user.id,
      { payment: FoodRunPayment.BALANCE, lines: lines([pizza.id, 1]) },
      NOW,
    )

    await expectFoodRunError(
      markPaid(id, user.id, true),
      ErrorCodes.foodRunPaidByBalance,
    )
    await markPaid(id, user.id, false)
  })

  it('setPaid refuses a share of a canceled run', async () => {
    const { id, host, c } = await seedSentScenario()
    await repository.send(id, host.id, SENT_AT)
    await repository.cancel(id, host.id, LATER)

    await expectFoodRunError(
      markPaid(id, c.id, true),
      ErrorCodes.foodRunStatusInvalid,
    )
    expect(
      (await repository.findParticipants(id)).find(
        (participant) => participant.userId === c.id,
      )?.paidAt,
    ).toBeNull()
  })

  it('deleting the host keeps the run with a null host', async () => {
    const host = await seedUser()
    const { id } = await seedRun(host.id)

    await usersRepository.deleteEntry(host.id)

    expect(await repository.findRun(id)).toMatchObject({ hostUserId: null })
    expect((await repository.get(id))?.host).toBeNull()
  })

  it('cancel of a sent run refunds each charge and takes the host credit back', async () => {
    const { id, host, a, b, c } = await seedSentScenario()
    await repository.send(id, host.id, SENT_AT)

    const result = await repository.cancel(id, host.id, LATER)

    expect(result).toEqual({
      participantIds: [host.id, a.id, b.id, c.id],
      bookings: [
        { userId: a.id, amount: 2200, balance: { from: 2800, to: 5000 } },
        { userId: b.id, amount: 800, balance: { from: 0, to: 800 } },
        { userId: host.id, amount: -3000, balance: { from: 3000, to: 0 } },
      ],
      cashToHandBack: [],
      hostBalance: { userId: host.id, from: 3000, to: 0 },
      skipped: { refunds: 0, credit: 0 },
    })
    const refunds = (await repository.findTransactionsOfRun(id)).filter(
      (transaction) =>
        transaction.kind === BalanceTransactionKind.FOOD_RUN_REFUND,
    )
    expect(
      refunds.map(({ userId, amount, createdByUserId, createdAt }) => ({
        userId,
        amount,
        createdByUserId,
        createdAt,
      })),
    ).toEqual([
      {
        userId: a.id,
        amount: 2200,
        createdByUserId: host.id,
        createdAt: LATER,
      },
      { userId: b.id, amount: 800, createdByUserId: host.id, createdAt: LATER },
      {
        userId: host.id,
        amount: -3000,
        createdByUserId: host.id,
        createdAt: LATER,
      },
    ])
    expect(await balances.balanceOf(a.id)).toBe(5000)
    expect(await balances.balanceOf(b.id)).toBe(800)
    expect(await balances.balanceOf(c.id)).toBe(10000)
    expect(await balances.balanceOf(host.id)).toBe(0)
    expect(await repository.findRun(id)).toMatchObject({
      status: FoodRunStatus.CANCELED,
    })
  })

  it('cancel leaves the host negative when the credit was spent', async () => {
    const { id, host } = await seedSentScenario()
    await repository.send(id, host.id, SENT_AT)
    const staff = await seedUser()
    await balances.book(
      host.id,
      BalanceTransactionKind.PAYOUT,
      3000,
      staff.id,
      SENT_AT,
    )

    const result = await repository.cancel(id, host.id, LATER)

    expect(result.hostBalance).toEqual({ userId: host.id, from: 0, to: -3000 })
    expect(await balances.balanceOf(host.id)).toBe(-3000)
    expect(await repository.findRun(id)).toMatchObject({
      status: FoodRunStatus.CANCELED,
    })
  })

  it('cancel resolves the cash shares marked paid for the host to hand back', async () => {
    const { id, host, a, c } = await seedSentScenario()
    const d = await seedUser('Dora')
    const [pizza, cola] = (await repository.findMenu(id)).map((item) => item.id)
    await repository.setOwnLines(
      id,
      d.id,
      { payment: FoodRunPayment.CASH, lines: lines([pizza, 1], [cola, 2]) },
      NOW,
    )
    // a's balance no longer covers the share at the send, so a falls back to cash
    await balances.seedTransaction(a.id, -4000)
    await repository.send(id, host.id, SENT_AT)
    await markPaid(id, a.id, true)
    await markPaid(id, d.id, true)
    // The host's own lines and c's unpaid cola are no money the host holds for someone else
    await markPaid(id, host.id, true)

    const result = await repository.cancel(id, host.id, LATER)

    expect(result.cashToHandBack).toEqual([
      { userId: a.id, displayName: a.username, amount: 2200 },
      { userId: d.id, displayName: 'Dora', amount: 1550 },
    ])
    expect(result.cashToHandBack.some((entry) => entry.userId === c.id)).toBe(
      false,
    )
    expect(await balances.balanceOf(a.id)).toBe(1000)
  })

  it('cancel reports the money of deleted users it left alone', async () => {
    const { id, host, a, b } = await seedSentScenario()
    await repository.send(id, host.id, SENT_AT)
    const staff = await seedUser()
    await usersRepository.deleteEntry(a.id)
    await usersRepository.deleteEntry(host.id)

    const result = await repository.cancel(id, staff.id, LATER)

    expect(result.bookings).toEqual([
      { userId: b.id, amount: 800, balance: { from: 0, to: 800 } },
    ])
    expect(result.hostBalance).toBeNull()
    expect(result.skipped).toEqual({ refunds: 2200, credit: 3000 })
  })

  it('cancel refunds the participants of a run whose host was deleted', async () => {
    const { id, host, a, b } = await seedSentScenario()
    await repository.send(id, host.id, SENT_AT)
    const staff = await seedUser()
    await usersRepository.deleteEntry(host.id)

    const result = await repository.cancel(id, staff.id, LATER)

    expect(result.bookings).toEqual([
      { userId: a.id, amount: 2200, balance: { from: 2800, to: 5000 } },
      { userId: b.id, amount: 800, balance: { from: 0, to: 800 } },
    ])
    expect(result.hostBalance).toBeNull()
    expect(result.skipped).toEqual({ refunds: 0, credit: 3000 })
    expect(await balances.balanceOf(a.id)).toBe(5000)
    expect(await balances.balanceOf(b.id)).toBe(800)
    expect(await repository.findRun(id)).toMatchObject({
      hostUserId: null,
      status: FoodRunStatus.CANCELED,
    })
  })

  it('cancel of an open run books nothing', async () => {
    const { id, host, a, b, c } = await seedSentScenario()

    const result = await repository.cancel(id, host.id, LATER)

    expect(result).toEqual({
      participantIds: [host.id, a.id, b.id, c.id],
      bookings: [],
      cashToHandBack: [],
      hostBalance: null,
      skipped: { refunds: 0, credit: 0 },
    })
    expect(await repository.findTransactionsOfRun(id)).toEqual([])
    expect(await repository.findRun(id)).toMatchObject({
      status: FoodRunStatus.CANCELED,
    })
  })

  it('refuses cancel after delivery', async () => {
    const { id, host } = await seedSentScenario()
    await repository.send(id, host.id, SENT_AT)
    await repository.setStatus(id, FoodRunStatus.DELIVERED, LATER)

    expect(await repository.findRun(id)).toMatchObject({
      status: FoodRunStatus.DELIVERED,
      deliveredAt: LATER,
    })
    await expectFoodRunError(
      repository.cancel(id, host.id, LATER),
      ErrorCodes.foodRunStatusInvalid,
    )
    await expectFoodRunError(
      repository.setStatus(id, FoodRunStatus.DELIVERED, LATER),
      ErrorCodes.foodRunStatusInvalid,
    )
  })

  it('a cancel racing a delivery or a second cancel refunds exactly once', async () => {
    const host = await seedUser()
    const user = await seedUser()
    await balances.seedTransaction(user.id, 1_000_000)

    const sendRun = async () => {
      const { id, items } = await seedRun(host.id)
      await repository.setOwnLines(
        id,
        user.id,
        { payment: FoodRunPayment.BALANCE, lines: lines([items[0].id, 1]) },
        NOW,
      )
      await repository.send(id, host.id, NOW)
      return id
    }

    const refundsOf = async (id: number) =>
      (await repository.findTransactionsOfRun(id)).filter(
        (transaction) =>
          transaction.kind === BalanceTransactionKind.FOOD_RUN_REFUND,
      )

    const ledgerSumOf = async (id: number) =>
      sumOf(
        (await repository.findTransactionsOfRun(id)).map(
          (transaction) => transaction.amount,
        ),
      )

    for (let round = 0; round < ROUNDS; round++) {
      const delivered = await sendRun()
      const outcomes = (
        await Promise.allSettled([
          first.cancel(delivered, host.id, LATER),
          second.setStatus(delivered, FoodRunStatus.DELIVERED, LATER),
        ])
      ).map(outcomeOf)
      expect(outcomes.filter((outcome) => outcome === 'done')).toHaveLength(1)
      expect(outcomes).toContain(ErrorCodes.foodRunStatusInvalid)
      const isCanceled = outcomes[0] === 'done'
      expect(await refundsOf(delivered)).toHaveLength(isCanceled ? 2 : 0)
      expect(await ledgerSumOf(delivered)).toBe(0)

      const canceled = await sendRun()
      const twice = (
        await Promise.allSettled([
          first.cancel(canceled, host.id, LATER),
          second.cancel(canceled, host.id, LATER),
        ])
      ).map(outcomeOf)
      expect([...twice].sort()).toEqual(
        ['done', ErrorCodes.foodRunStatusInvalid].sort(),
      )
      expect(await refundsOf(canceled)).toHaveLength(2)
      expect(await ledgerSumOf(canceled)).toBe(0)
    }
  })

  it('lists runs with the participant count, the total and the own share', async () => {
    const { id, host, a } = await seedSentScenario()
    const stranger = await seedUser()

    const entry = {
      id,
      title: 'Pizza night',
      status: FoodRunStatus.OPEN,
      deadline: DEADLINE,
      hostDisplayName: host.username,
      participantCount: 4,
      total: 4250,
    }
    expect(
      (await repository.list(a.id)).filter((run) => run.id === id),
    ).toEqual([
      {
        ...entry,
        ownShare: 2200,
        isHost: false,
        ownPayment: {
          payment: FoodRunPayment.BALANCE,
          chargedAmount: 0,
          paidAt: null,
        },
      },
    ])
    expect(
      (await repository.list(stranger.id)).filter((run) => run.id === id),
    ).toEqual([{ ...entry, ownShare: 0, isHost: false, ownPayment: null }])
    expect(
      (await repository.list(host.id)).find((run) => run.id === id),
    ).toMatchObject({ isHost: true })
  })

  it('lists the own share as charged after the send and a cash share as paid once marked', async () => {
    const { id, host, a, c } = await seedSentScenario()
    await repository.send(id, host.id, SENT_AT)
    await markPaid(id, c.id, true)

    expect(
      (await repository.list(a.id)).find((run) => run.id === id)?.ownPayment,
    ).toEqual({
      payment: FoodRunPayment.BALANCE,
      chargedAmount: 2200,
      paidAt: null,
    })
    expect(
      (await repository.list(c.id)).find((run) => run.id === id)?.ownPayment,
    ).toEqual({
      payment: FoodRunPayment.CASH,
      chargedAmount: 0,
      paidAt: LATER.toISOString(),
    })
  })

  it('lists a run nobody joined yet with nothing counted', async () => {
    const host = await seedUser()
    const { id } = await seedRun(host.id)

    expect(
      (await repository.list(host.id)).find((run) => run.id === id),
    ).toMatchObject({
      participantCount: 0,
      total: 0,
      ownShare: 0,
      isHost: true,
      ownPayment: null,
    })
  })

  describe('menu items', () => {
    const CALZONE = { name: 'Calzone', price: 1050 }
    const PLAYER = (userId: number) => ({ userId, isManager: false })
    const MANAGER = (userId: number) => ({ userId, isManager: true })

    it('should add a dish with the adder', async () => {
      const host = await seedUser()
      const attendee = await seedUser()
      const { id } = await seedRun(host.id)

      const itemId = await repository.addMenuItem(id, attendee.id, CALZONE, NOW)

      const added = (await repository.findMenu(id)).find(
        (item) => item.id === itemId,
      )
      expect(added).toMatchObject({ ...CALZONE, addedByUserId: attendee.id })
    })

    it('should refuse to add after the deadline', async () => {
      const host = await seedUser()
      const attendee = await seedUser()
      const { id } = await seedRun(host.id)

      await expectFoodRunError(
        repository.addMenuItem(id, attendee.id, CALZONE, AFTER_DEADLINE),
        ErrorCodes.foodRunNotOpen,
      )
    })

    it('should refuse the 51st dish', async () => {
      const host = await seedUser()
      const attendee = await seedUser()
      const menu = Array.from({ length: 50 }, (_, index) => ({
        name: `Dish ${index}`,
        price: 100,
      }))
      const { id } = await seedRun(host.id, menu)

      await expectFoodRunError(
        repository.addMenuItem(id, attendee.id, CALZONE, NOW),
        ErrorCodes.foodRunMenuFull,
      )
      expect(await repository.findMenu(id)).toHaveLength(50)
    })

    it('should take the 50th dish', async () => {
      const host = await seedUser()
      const attendee = await seedUser()
      const menu = Array.from({ length: 49 }, (_, index) => ({
        name: `Dish ${index}`,
        price: 100,
      }))
      const { id } = await seedRun(host.id, menu)

      await repository.addMenuItem(id, attendee.id, CALZONE, NOW)

      expect(await repository.findMenu(id)).toHaveLength(50)
    })

    it.each([FoodRunStatus.ORDERED, FoodRunStatus.CANCELED])(
      'should refuse a manager to add, change and remove dishes of a run that is %s',
      async (status) => {
        const host = await seedUser()
        const participant = await seedUser()
        const { id, items } = await seedRun(host.id)
        const [pizza, cola] = items
        await repository.setOwnLines(
          id,
          participant.id,
          { payment: FoodRunPayment.CASH, lines: lines([pizza.id, 1]) },
          NOW,
        )
        if (status === FoodRunStatus.ORDERED) {
          await repository.send(id, host.id, SENT_AT)
        } else {
          await repository.cancel(id, host.id, SENT_AT)
        }

        await expectFoodRunError(
          repository.addMenuItem(id, host.id, CALZONE, NOW),
          ErrorCodes.foodRunNotOpen,
        )
        await expectFoodRunError(
          repository.changeMenuItem(
            id,
            cola.id,
            MANAGER(host.id),
            { name: 'Cola zero', price: 350 },
            NOW,
          ),
          ErrorCodes.foodRunNotOpen,
        )
        await expectFoodRunError(
          repository.removeMenuItem(id, cola.id, MANAGER(host.id), NOW),
          ErrorCodes.foodRunNotOpen,
        )
        expect(await repository.findMenu(id)).toEqual(items)
      },
    )

    it('should let the adder change their dish and report isOwn', async () => {
      const host = await seedUser()
      const attendee = await seedUser()
      const { id } = await seedRun(host.id)
      const itemId = await repository.addMenuItem(id, attendee.id, CALZONE, NOW)

      const result = await repository.changeMenuItem(
        id,
        itemId,
        PLAYER(attendee.id),
        { name: 'Calzone XL', price: 1250 },
        NOW,
      )

      expect(result).toEqual({ isOwn: true, repricedUserIds: [] })
      const changed = (await repository.findMenu(id)).find(
        (item) => item.id === itemId,
      )
      expect(changed).toMatchObject({ name: 'Calzone XL', price: 1250 })
    })

    it("should refuse someone else's dish to a non-manager", async () => {
      const host = await seedUser()
      const attendee = await seedUser()
      const other = await seedUser()
      const { id, items } = await seedRun(host.id)
      const itemId = await repository.addMenuItem(id, attendee.id, CALZONE, NOW)
      const [hostDish] = items

      await expectFoodRunError(
        repository.changeMenuItem(id, itemId, PLAYER(other.id), COLA, NOW),
        ErrorCodes.accessDenied,
      )
      // A dish without an adder is nobody's own
      await expectFoodRunError(
        repository.changeMenuItem(
          id,
          hostDish.id,
          PLAYER(attendee.id),
          COLA,
          NOW,
        ),
        ErrorCodes.accessDenied,
      )
      await expectFoodRunError(
        repository.removeMenuItem(id, hostDish.id, PLAYER(attendee.id), NOW),
        ErrorCodes.accessDenied,
      )
      const menu = await repository.findMenu(id)
      expect(menu.find((item) => item.id === itemId)).toMatchObject(CALZONE)
      expect(menu.find((item) => item.id === hostDish.id)).toMatchObject(PIZZA)
    })

    it('should let a manager change any dish after the deadline while open', async () => {
      const host = await seedUser()
      const attendee = await seedUser()
      const { id } = await seedRun(host.id)
      const itemId = await repository.addMenuItem(id, attendee.id, CALZONE, NOW)

      await expect(
        repository.changeMenuItem(
          id,
          itemId,
          MANAGER(host.id),
          { name: 'Calzone', price: 1100 },
          AFTER_DEADLINE,
        ),
      ).resolves.toEqual({ isOwn: false, repricedUserIds: [] })
    })

    it('should refuse an adder after the deadline', async () => {
      const host = await seedUser()
      const attendee = await seedUser()
      const { id } = await seedRun(host.id)
      const itemId = await repository.addMenuItem(id, attendee.id, CALZONE, NOW)

      await expectFoodRunError(
        repository.changeMenuItem(
          id,
          itemId,
          PLAYER(attendee.id),
          COLA,
          AFTER_DEADLINE,
        ),
        ErrorCodes.foodRunNotOpen,
      )
    })

    it('should clear the paid mark and return whoever ordered a repriced dish', async () => {
      const host = await seedUser()
      const attendee = await seedUser()
      const participant = await seedUser()
      const { id } = await seedRun(host.id)
      const itemId = await repository.addMenuItem(id, attendee.id, CALZONE, NOW)
      await repository.setOwnLines(
        id,
        participant.id,
        { payment: FoodRunPayment.CASH, lines: lines([itemId, 1]) },
        NOW,
      )
      await markPaid(id, participant.id, true)

      const result = await repository.changeMenuItem(
        id,
        itemId,
        PLAYER(attendee.id),
        { name: 'Calzone', price: 1100 },
        NOW,
      )

      expect(result).toEqual({
        isOwn: true,
        repricedUserIds: [participant.id],
      })
      const [row] = await repository.findParticipants(id)
      expect(row.paidAt).toBeNull()
    })

    it('should refuse a dish of another run', async () => {
      const host = await seedUser()
      const attendee = await seedUser()
      const { id } = await seedRun(host.id)
      const other = await seedRun(host.id)
      const otherItemId = await repository.addMenuItem(
        other.id,
        attendee.id,
        CALZONE,
        NOW,
      )

      await expectFoodRunError(
        repository.changeMenuItem(id, otherItemId, MANAGER(host.id), COLA, NOW),
        ErrorCodes.foodRunMenuItemUnknown,
      )
      await expectFoodRunError(
        repository.removeMenuItem(id, otherItemId, MANAGER(host.id), NOW),
        ErrorCodes.foodRunMenuItemUnknown,
      )
      expect(await repository.findMenu(other.id)).toHaveLength(4)
    })

    it('should refuse to remove an ordered dish', async () => {
      const host = await seedUser()
      const attendee = await seedUser()
      const participant = await seedUser()
      const { id } = await seedRun(host.id)
      const ordered = await repository.addMenuItem(
        id,
        attendee.id,
        CALZONE,
        NOW,
      )
      const free = await repository.addMenuItem(id, attendee.id, COLA, NOW)
      await repository.setOwnLines(
        id,
        participant.id,
        { payment: FoodRunPayment.CASH, lines: lines([ordered, 1]) },
        NOW,
      )

      await expectFoodRunError(
        repository.removeMenuItem(id, ordered, PLAYER(attendee.id), NOW),
        ErrorCodes.foodRunMenuItemInUse,
      )
      await expect(
        repository.removeMenuItem(id, free, PLAYER(attendee.id), NOW),
      ).resolves.toEqual({ isOwn: true })
      const ids = (await repository.findMenu(id)).map((item) => item.id)
      expect(ids).toContain(ordered)
      expect(ids).not.toContain(free)
    })

    it('should keep addedByUserId when the host edits the menu', async () => {
      const host = await seedUser()
      const attendee = await seedUser()
      const { id } = await seedRun(host.id)
      const itemId = await repository.addMenuItem(id, attendee.id, CALZONE, NOW)

      await repository.edit(id, {
        title: 'Pizza night',
        description: '',
        deadline: DEADLINE,
        addedMenuItems: [],
        changedMenuItems: [{ id: itemId, name: 'Calzone XL' }],
        removedMenuItemIds: [],
      })

      const kept = (await repository.findMenu(id)).find(
        (item) => item.id === itemId,
      )
      expect(kept?.addedByUserId).toBe(attendee.id)
    })

    it("should leave a dish the host's edit does not mention as it is", async () => {
      const host = await seedUser()
      const attendee = await seedUser()
      const { id, items } = await seedRun(host.id)
      const [pizza] = items
      // The host's dialog was opened before the attendee added a dish, so it knows nothing of it
      const itemId = await repository.addMenuItem(id, attendee.id, CALZONE, NOW)

      await repository.edit(id, {
        title: 'Pizza night',
        description: '',
        deadline: LATER.toISOString(),
        addedMenuItems: [],
        changedMenuItems: [{ id: pizza.id, name: 'Pizza XL', price: 1200 }],
        removedMenuItemIds: [],
      })

      const menu = await repository.findMenu(id)
      expect(menu).toHaveLength(4)
      expect(menu.find((item) => item.id === itemId)).toMatchObject({
        ...CALZONE,
        addedByUserId: attendee.id,
      })
      expect(menu.find((item) => item.id === pizza.id)).toMatchObject({
        name: 'Pizza XL',
        price: 1200,
      })
    })

    it('should remove the dishes the edit names and keep the others', async () => {
      const host = await seedUser()
      const attendee = await seedUser()
      const { id, items } = await seedRun(host.id)
      const [pizza, cola, salad] = items
      const itemId = await repository.addMenuItem(id, attendee.id, CALZONE, NOW)

      await repository.edit(id, {
        title: 'Pizza night',
        description: '',
        deadline: DEADLINE,
        addedMenuItems: [],
        changedMenuItems: [],
        removedMenuItemIds: [cola.id, itemId],
      })

      expect((await repository.findMenu(id)).map((item) => item.id)).toEqual([
        pizza.id,
        salad.id,
      ])
    })

    it('should never delete a dish of another run named as removed', async () => {
      const host = await seedUser()
      const attendee = await seedUser()
      const { id, items } = await seedRun(host.id)
      const other = await seedRun(host.id)
      const otherItemId = await repository.addMenuItem(
        other.id,
        attendee.id,
        CALZONE,
        NOW,
      )

      await repository.edit(id, {
        title: 'Pizza night',
        description: '',
        deadline: DEADLINE,
        addedMenuItems: [],
        changedMenuItems: [],
        removedMenuItemIds: [otherItemId, other.items[0].id],
      })

      expect(await repository.findMenu(id)).toEqual(items)
      expect(
        (await repository.findMenu(other.id)).map((item) => item.id),
      ).toEqual([...other.items.map((item) => item.id), otherItemId])
    })

    it("should keep a participant's change to the field the host did not change", async () => {
      const host = await seedUser()
      const attendee = await seedUser()
      const { id } = await seedRun(host.id)
      const itemId = await repository.addMenuItem(id, attendee.id, CALZONE, NOW)
      // The attendee repriced the dish while the host's dialog was open, and the host renamed it there
      await repository.changeMenuItem(
        id,
        itemId,
        PLAYER(attendee.id),
        { name: CALZONE.name, price: 1500 },
        NOW,
      )

      await repository.edit(id, {
        title: 'Pizza night',
        description: '',
        deadline: DEADLINE,
        addedMenuItems: [],
        changedMenuItems: [{ id: itemId, name: 'Calzone XL' }],
        removedMenuItemIds: [],
      })

      expect(
        (await repository.findMenu(id)).find((item) => item.id === itemId),
      ).toMatchObject({ name: 'Calzone XL', price: 1500 })
    })

    it('should skip a changed dish its adder removed meanwhile and save the rest', async () => {
      const host = await seedUser()
      const attendee = await seedUser()
      const { id } = await seedRun(host.id)
      const itemId = await repository.addMenuItem(id, attendee.id, CALZONE, NOW)
      await repository.removeMenuItem(id, itemId, PLAYER(attendee.id), NOW)

      await repository.edit(id, {
        title: 'Pizza and more',
        description: '',
        deadline: LATER.toISOString(),
        addedMenuItems: [],
        changedMenuItems: [{ id: itemId, name: 'Calzone XL' }],
        removedMenuItemIds: [],
      })

      const run = await repository.get(id)
      expect(run).toMatchObject({
        title: 'Pizza and more',
        deadline: LATER.toISOString(),
      })
      expect(run?.menu.map((item) => item.id)).not.toContain(itemId)
    })

    it('should refuse a dish the edit both changes and removes', async () => {
      const host = await seedUser()
      const { id, items } = await seedRun(host.id)

      await expectFoodRunError(
        repository.edit(id, {
          title: 'Pizza night',
          description: '',
          deadline: DEADLINE,
          addedMenuItems: [],
          changedMenuItems: [{ id: items[0].id, price: 100 }],
          removedMenuItemIds: [items[0].id],
        }),
        ErrorCodes.foodRunMenuItemUnknown,
      )
    })

    it('should refuse an edit that leaves more than 50 dishes on the menu', async () => {
      const host = await seedUser()
      const attendee = await seedUser()
      const menu = Array.from({ length: 49 }, (_, index) => ({
        name: `Dish ${index}`,
        price: 100,
      }))
      const { id, items } = await seedRun(host.id, menu)
      // The 50th dish came from an attendee while the host's dialog showed 49
      await repository.addMenuItem(id, attendee.id, CALZONE, NOW)
      const edit = (added: number, removedMenuItemIds: number[] = []) =>
        repository.edit(id, {
          title: 'Pizza night',
          description: '',
          deadline: DEADLINE,
          addedMenuItems: Array.from({ length: added }, () => COLA),
          changedMenuItems: [],
          removedMenuItemIds,
        })

      await expectFoodRunError(edit(1), ErrorCodes.foodRunMenuFull)
      expect(await repository.findMenu(id)).toHaveLength(50)

      await edit(1, [items[0].id])
      expect(await repository.findMenu(id)).toHaveLength(50)
    })
  })
})

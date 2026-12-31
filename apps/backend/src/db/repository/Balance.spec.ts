import { UserStatus } from '@repo/shared/src/api/typeList.schema'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import mysql, { type Pool } from 'mysql2/promise'
import { drizzle, type MySql2Database } from 'drizzle-orm/mysql2'
import { eq } from 'drizzle-orm'
import { randomUUID } from 'node:crypto'
import BalanceRepository from './Balance'
import BalanceTestRepository from '~/tests/db/repositories/BalanceTest'
import UsersTestRepository from '~/tests/db/repositories/UsersTest'
import PermissionGroupsTestRepository from '~/tests/db/repositories/PermissionGroupsTest'
import getDrizzleClient, { DrizzleSetup } from '~/tests/setup/getDrizzleClient'
import usersTable from '~/src/db/schema/users'
import OrderError from '~/src/services/orders/OrderError'
import { ErrorCodes } from '~/src/fastify/errors/customErrors'
import { BalanceTransactionKind } from '@repo/shared/src/api/general/orders/orderTypes'

// The columns are datetimes without fractions, so a time to compare with has whole seconds
const nowInSeconds = () => new Date(Math.floor(Date.now() / 1000) * 1000)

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

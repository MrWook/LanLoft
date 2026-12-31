import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import getDrizzleClient, { DrizzleSetup } from '~/tests/setup/getDrizzleClient'
import UsersTestRepository from '~/tests/db/repositories/UsersTest'
import PermissionGroupsTestRepository from '~/tests/db/repositories/PermissionGroupsTest'
import AuditLogTestRepository from '~/tests/db/repositories/AuditLogTest'
import BalanceTestRepository from '~/tests/db/repositories/BalanceTest'
import BoardPostsTestRepository from '~/tests/db/repositories/BoardPostsTest'
import HelpDeskTicketsTestRepository from '~/tests/db/repositories/HelpDeskTicketsTest'
import paymentMethodsTable from '~/src/db/schema/orders/paymentMethods'
import ordersTable from '~/src/db/schema/orders/orders'
import orderItemsTable from '~/src/db/schema/orders/orderItems'
import { BalanceTransactionKind } from '@repo/shared/src/api/general/orders/orderTypes'
import exportUserData from './exportUserData'

describe('exportUserData', () => {
  let drizzleSetup: DrizzleSetup
  let users: UsersTestRepository
  let audit: AuditLogTestRepository
  let balance: BalanceTestRepository
  let posts: BoardPostsTestRepository
  let tickets: HelpDeskTicketsTestRepository
  let permissionGroupId: number
  let paymentMethodId: number

  beforeAll(async () => {
    drizzleSetup = await getDrizzleClient()
    const { db } = drizzleSetup
    users = new UsersTestRepository(db)
    audit = new AuditLogTestRepository(db)
    balance = new BalanceTestRepository(db)
    posts = new BoardPostsTestRepository(db)
    tickets = new HelpDeskTicketsTestRepository(db)
    permissionGroupId = (
      await new PermissionGroupsTestRepository(db).seedEntry()
    ).id
    const [method] = await db
      .insert(paymentMethodsTable)
      .values({ name: 'export-spec cash' })
      .$returningId()
    paymentMethodId = method.id
  })

  afterAll(async () => {
    await drizzleSetup.stop()
  })

  // one row of everything the first user can have, so a spec sees both what is exported and what is left out
  const seedRows = async (userId: number, username: string, label: string) => {
    const { db } = drizzleSetup
    const now = new Date('2026-11-20T10:00:00.000Z')
    const [order] = await db
      .insert(ordersTable)
      .values({
        userId,
        paymentMethodId,
        note: label,
        createdAt: now,
        statusChangedAt: now,
      })
      .$returningId()
    await db.insert(orderItemsTable).values({
      orderId: order.id,
      name: `${label} fries`,
      quantity: 2,
      price: 350,
    })
    await balance.seedTransaction(userId, 500, BalanceTransactionKind.TOP_UP)
    await posts.seedEntry(userId, { title: `${label} post` })
    await tickets.seedEntry({ userId, text: `${label} ticket` })
    await audit.seedEntry({
      userId,
      username,
      scope: 'attendee',
      routeName: 'profileEdit',
      change: `${label} change`,
    })
  }

  it('should export only the rows of the user', async () => {
    const first = await users.seedEntry({ permissionGroupId })
    const second = await users.seedEntry({ permissionGroupId })
    await seedRows(first.id, first.username, 'first')
    await seedRows(second.id, second.username, 'second')

    const result = await exportUserData(drizzleSetup.db, first.id)

    expect(result!.profile.username).toBe(first.username)
    expect(result!.orders).toHaveLength(1)
    expect(result!.orders[0]).toMatchObject({
      note: 'first',
      paymentMethod: 'export-spec cash',
    })
    expect(result!.orders[0].items).toEqual([
      expect.objectContaining({ name: 'first fries', quantity: 2, price: 350 }),
    ])
    expect(result!.balanceTransactions).toHaveLength(1)
    expect(result!.balanceTransactions[0]).toMatchObject({ amount: 500 })
    expect(result!.boardPosts.map((post) => post.title)).toEqual(['first post'])
    expect(result!.helpDeskTickets.map((ticket) => ticket.text)).toEqual([
      'first ticket',
    ])
    expect(result!.auditEntries.map((entry) => entry.change)).toEqual([
      'first change',
    ])
    expect(JSON.stringify(result)).not.toContain('second')
  })

  it('should leave out the password hash and the time it changed', async () => {
    const user = await users.seedEntry({
      permissionGroupId,
      password: 'secret-hash-value',
      passwordChangedAt: new Date('2026-11-01T00:00:00.000Z'),
    })

    const result = await exportUserData(drizzleSetup.db, user.id)

    expect(JSON.stringify(result)).not.toContain('secret-hash-value')
    expect(result!.profile).not.toHaveProperty('password')
    expect(result!.profile).not.toHaveProperty('passwordChangedAt')
  })

  it('should leave out the staff audit rows of the user', async () => {
    const user = await users.seedEntry({ permissionGroupId })
    await audit.seedEntry({
      userId: user.id,
      username: user.username,
      scope: 'staff',
      change: 'staff-only change',
    })
    await audit.seedEntry({
      userId: user.id,
      username: user.username,
      scope: 'attendee',
      change: 'attendee change',
    })

    const result = await exportUserData(drizzleSetup.db, user.id)

    expect(result!.auditEntries.map((entry) => entry.change)).toEqual([
      'attendee change',
    ])
  })

  it('should answer empty lists and no seat for a user without rows', async () => {
    const user = await users.seedEntry({ permissionGroupId })

    const result = await exportUserData(drizzleSetup.db, user.id)

    expect(result).toMatchObject({
      orders: [],
      balanceTransactions: [],
      foodRunShares: [],
      tournamentTeams: [],
      pollVotes: [],
      boardPosts: [],
      helpDeskTickets: [],
      gameSearches: [],
      seat: null,
      timetableReminders: [],
      auditEntries: [],
    })
    expect(new Date(result!.exportedAt).getTime()).not.toBeNaN()
  })

  it('should answer null for a user that does not exist', async () => {
    expect(await exportUserData(drizzleSetup.db, 2_000_000_000)).toBeNull()
  })
})

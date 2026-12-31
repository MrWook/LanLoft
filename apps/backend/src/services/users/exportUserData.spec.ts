import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import getDrizzleClient, { DrizzleSetup } from '~/tests/setup/getDrizzleClient'
import UsersTestRepository from '~/tests/db/repositories/UsersTest'
import PermissionGroupsTestRepository from '~/tests/db/repositories/PermissionGroupsTest'
import AuditLogTestRepository from '~/tests/db/repositories/AuditLogTest'
import BalanceTestRepository from '~/tests/db/repositories/BalanceTest'
import BoardPostsTestRepository from '~/tests/db/repositories/BoardPostsTest'
import HelpDeskTicketsTestRepository from '~/tests/db/repositories/HelpDeskTicketsTest'
import paymentMethodsTable from '~/src/db/schema/orders/paymentMethods'
import dutyShiftsTable from '~/src/db/schema/dutyShifts'
import foodRunsTable from '~/src/db/schema/foodRuns/foodRuns'
import balanceCardsTable from '~/src/db/schema/orders/balanceCards'
import etiPlayerLinksTable from '~/src/db/schema/independent/etiPlayerLinks'
import notificationMutesTable from '~/src/db/schema/notificationMutes'
import gameFollowsTable from '~/src/db/schema/gameFollows'
import GamesTestRepository from '~/tests/db/repositories/GamesTest'
import { HOME_SECTIONS } from '@repo/shared/src/api/admin/settings/settingsTypes'
import homeLayoutsTable from '~/src/db/schema/homeLayouts'
import { EtiPlayerSource } from '~/src/db/schema/independent/etiPlayers'
import { FoodRunStatus } from '@repo/shared/src/api/general/foodRuns/foodRunTypes'
import ordersTable from '~/src/db/schema/orders/orders'
import orderItemsTable from '~/src/db/schema/orders/orderItems'
import { BalanceTransactionKind } from '@repo/shared/src/api/general/orders/orderTypes'
import TournamentTestRepository from '~/tests/db/repositories/TournamentTest'
import TournamentRemindersRepository from '~/src/db/repository/TournamentReminders'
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
      listPrice: 350,
    })
    await balance.seedTransaction(userId, 500, BalanceTransactionKind.TOP_UP)
    await posts.seedEntry(userId, { title: `${label} post` })
    await tickets.seedEntry({
      userId,
      text: `${label} ticket`,
      answer: `${label} answer`,
    })
    await audit.seedEntry({
      userId,
      username,
      scope: 'attendee',
      routeName: 'profileEdit',
      change: `${label} change`,
    })
    await db.insert(dutyShiftsTable).values({
      title: `${label} shift`,
      userId,
      start: now,
      end: new Date('2026-11-20T12:00:00.000Z'),
    })
    await db.insert(foodRunsTable).values({
      title: `${label} run`,
      description: '',
      hostUserId: userId,
      deadline: now,
      status: FoodRunStatus.OPEN,
      createdAt: now,
    })
    await db.insert(balanceCardsTable).values({
      uid: `${label}-card-uid`,
      userId,
      linkedAt: now,
    })
    await db.insert(etiPlayerLinksTable).values({
      source: EtiPlayerSource.ETI,
      sourceKey: `${label}-machine`,
      userId,
      linkedAt: now,
    })
    await db
      .insert(notificationMutesTable)
      .values({ userId, area: `${label}-area` })
    await db.insert(homeLayoutsTable).values({
      userId,
      sectionOrder: [...HOME_SECTIONS].reverse().join(','),
      hiddenSections: label === 'first' ? 'server' : 'weekend',
    })
    const game = await new GamesTestRepository(db).seedEntry()
    await db
      .insert(gameFollowsTable)
      .values({ userId, gameName: game.name, createdAt: now })
    return game.name
  }

  it('should export only the rows of the user', async () => {
    const first = await users.seedEntry({ permissionGroupId })
    const second = await users.seedEntry({ permissionGroupId })
    const followedGame = await seedRows(first.id, first.username, 'first')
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
    expect(result!.helpDeskTickets.map((ticket) => ticket.answer)).toEqual([
      'first answer',
    ])
    expect(result!.auditEntries.map((entry) => entry.change)).toEqual([
      'first change',
    ])
    expect(result!.dutyShifts.map((shift) => shift.title)).toEqual([
      'first shift',
    ])
    expect(result!.hostedFoodRuns.map((run) => run.title)).toEqual([
      'first run',
    ])
    expect(result!.balanceCard).toEqual({
      uid: 'first-card-uid',
      linkedAt: '2026-11-20T10:00:00.000Z',
    })
    expect(result!.etiPlayerLinks.map((link) => link.sourceKey)).toEqual([
      'first-machine',
    ])
    expect(result!.notificationMutes).toEqual(['first-area'])
    expect(result!.gameFollows).toEqual([followedGame])
    expect(result!.homeLayout.hiddenSections).toEqual(['server'])
    expect(result!.homeLayout.order).toEqual([...HOME_SECTIONS].reverse())
    expect(JSON.stringify(result)).not.toContain('second')
  })

  it('should export the tournament reminders the user set, without the ones written for a team member', async () => {
    const { db } = drizzleSetup
    const tournaments = new TournamentTestRepository(db)
    const reminders = new TournamentRemindersRepository(db)
    const user = await users.seedEntry({ permissionGroupId })
    const other = await users.seedEntry({ permissionGroupId })
    const start = new Date('2026-11-21T18:00:00.000Z')
    const set = await tournaments.seedEntry({
      name: 'export-spec set cup',
      startsAt: start,
    })
    const sent = await tournaments.seedEntry({
      name: 'export-spec sent cup',
      startsAt: start,
    })
    const implicit = await tournaments.seedEntry({
      name: 'export-spec implicit cup',
      startsAt: start,
    })
    await reminders.set(set.id, user.id)
    await reminders.set(sent.id, user.id)
    await reminders.markSent(sent.id, start, [user.id])
    await reminders.markSent(implicit.id, start, [user.id])
    await reminders.set(set.id, other.id)

    const result = await exportUserData(db, user.id)

    expect(result!.tournamentReminders).toEqual([
      { tournamentId: set.id, name: 'export-spec set cup', sentForStart: null },
      {
        tournamentId: sent.id,
        name: 'export-spec sent cup',
        sentForStart: '2026-11-21T18:00:00.000Z',
      },
    ])

    for (const tournament of [set, sent, implicit]) {
      await tournaments.deleteEntry(tournament.id)
    }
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
      tournamentReminders: [],
      dutyShifts: [],
      hostedFoodRuns: [],
      balanceCard: null,
      etiPlayerLinks: [],
      notificationMutes: [],
      gameFollows: [],
      homeLayout: { order: null, hiddenSections: [] },
      auditEntries: [],
    })
    expect(new Date(result!.exportedAt).getTime()).not.toBeNaN()
  })

  it('should answer null for a user that does not exist', async () => {
    expect(await exportUserData(drizzleSetup.db, 2_000_000_000)).toBeNull()
  })
})

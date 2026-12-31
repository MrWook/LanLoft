import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest'
import { asc, count, eq, inArray, sql, type SQL } from 'drizzle-orm'
import type { MySql2Database } from 'drizzle-orm/mysql2'
import {
  BalanceTransactionKind,
  OrderLineKind,
  OrderStatus,
} from '@repo/shared/src/api/general/orders/orderTypes'
import { ErrorCodes } from '../../fastify/errors/customErrors'
import archiveParty from './archiveParty'
import * as carryOver from './carryOver'
import PartyArchiveError from './PartyArchiveError'
import DownloadsTestRepository from '~/tests/db/repositories/DownloadsTest'
import downloadsTable from '~/src/db/schema/independent/downloads'
import SettingsRepository from '~/src/db/repository/Settings'
import PartiesRepository from '~/src/db/repository/Parties'
import etiPlayersTable from '~/src/db/schema/independent/etiPlayers'
import etiGameSessionsTable from '~/src/db/schema/independent/etiGameSessions'
import balanceTransactionsTable from '~/src/db/schema/orders/balanceTransactions'
import ordersTable from '~/src/db/schema/orders/orders'
import partiesTable from '~/src/db/schema/independent/parties'
import usersTable from '~/src/db/schema/users'
import gameServersTable from '~/src/db/schema/gameServers'
import gameServersInfoTable from '~/src/db/schema/gameServersInfo'
import gameServerStatusEventsTable from '~/src/db/schema/gameServerStatusEvents'
import GameServersTestRepository from '~/tests/db/repositories/GameServersTest'
import balanceCardsTable from '~/src/db/schema/orders/balanceCards'
import pushSubscriptionsTable from '~/src/db/schema/pushSubscriptions'
import timetableRemindersTable from '~/src/db/schema/timetableReminders'
import BoardPostsTestRepository from '~/tests/db/repositories/BoardPostsTest'
import TimetableTestRepository from '~/tests/db/repositories/TimetableTest'
import DutyShiftsTestRepository from '~/tests/db/repositories/DutyShiftsTest'
import DutyShiftsRepository from '~/src/db/repository/DutyShifts'
import timetableTable from '~/src/db/schema/independent/timetable'
import dutyShiftsTable from '~/src/db/schema/dutyShifts'
import dutyShiftSeriesTable from '~/src/db/schema/dutyShiftSeries'
import { BoardPostKind } from '@repo/shared/src/api/general/board/boardFields.schema'
import UsersTestRepository from '~/tests/db/repositories/UsersTest'
import PermissionGroupsTestRepository from '~/tests/db/repositories/PermissionGroupsTest'
import EtiPlayersTestRepository from '~/tests/db/repositories/EtiPlayersTest'
import EtiGameSessionsTestRepository from '~/tests/db/repositories/EtiGameSessionsTest'
import BalanceTestRepository from '~/tests/db/repositories/BalanceTest'
import SettingsTestRepository from '~/tests/db/repositories/SettingsTest'
import OrderCatalogTestRepository from '~/tests/db/repositories/OrderCatalogTest'
import OrdersTestRepository from '~/tests/db/repositories/OrdersTest'
import saveSettings from '~/src/services/settings/saveSettings'
import ScreenPanelsTestRepository from '~/tests/db/repositories/ScreenPanelsTest'
import SponsorsTestRepository from '~/tests/db/repositories/SponsorsTest'
import SponsorClicksRepository from '~/src/db/repository/SponsorClicks'
import createIsolatedDatabase, {
  ISOLATED_DATABASE_TIMEOUT,
  type IsolatedDatabase,
} from '~/tests/setup/createIsolatedDatabase'

const NEXT_PARTY = {
  name: 'LanLoft 2027',
  start: '2027-03-12',
  end: '2027-03-14',
  acceptOpenMoney: false,
}

// The spec runs on a database of its own, since the archive empties whole tables, which the specs on the shared one
// would lose.
describe('archiveParty', () => {
  let isolated: IsolatedDatabase
  let userId: number
  let settings: SettingsTestRepository
  let balances: BalanceTestRepository

  const countRows = async (
    table:
      | typeof etiPlayersTable
      | typeof etiGameSessionsTable
      | typeof partiesTable
      | typeof balanceTransactionsTable
      | typeof ordersTable,
  ) => {
    const [{ total }] = await isolated.db
      .select({ total: count() })
      .from(table)
      .execute()
    return total
  }

  const expectRefusal = async (promise: Promise<unknown>, code: ErrorCodes) => {
    const error: unknown = await promise.catch((caught: unknown) => caught)
    expect(error).toBeInstanceOf(PartyArchiveError)
    expect((error as PartyArchiveError).code).toBe(code)
  }

  beforeAll(async () => {
    isolated = await createIsolatedDatabase()
    settings = new SettingsTestRepository(isolated.db)
    balances = new BalanceTestRepository(isolated.db)
    const permissionGroupId = (
      await new PermissionGroupsTestRepository(isolated.db).seedEntry()
    ).id
    userId = (
      await new UsersTestRepository(isolated.db).seedEntry({
        permissionGroupId,
      })
    ).id
  }, ISOLATED_DATABASE_TIMEOUT)

  // The party that is running: its settings and a game someone plays
  beforeEach(async () => {
    for (const table of [
      'parties',
      'etiGameSessions',
      'etiPlayers',
      'balanceTransactions',
      'orderItems',
      'orders',
      'timetableReminders',
      'timetable',
      'dutyShifts',
      'dutyShiftSeries',
    ]) {
      await isolated.db.execute(sql.raw(`DELETE FROM \`${table}\``))
    }
    await settings.deleteAll()
    for (const [name, value] of [
      ['name', 'LanLoft 2026'],
      ['lanPartyStart', '2026-11-20'],
      ['lanPartyEnd', '2026-11-22'],
      ['language', 'de'],
    ]) {
      await settings.seedEntry({ name, value })
    }
    const player = await new EtiPlayersTestRepository(isolated.db).seedEntry()
    await new EtiGameSessionsTestRepository(isolated.db).seedEntry({
      playerId: player.id,
    })
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  afterAll(async () => {
    await isolated.stop()
  })

  it('stores the recap of the running party and wipes it', async () => {
    const { id } = await archiveParty(isolated.db, NEXT_PARTY)

    const party = await new PartiesRepository(isolated.db).findById(id)
    expect(party).toMatchObject({
      name: 'LanLoft 2026',
      start: new Date('2026-11-20T00:00:00.000Z'),
      end: new Date('2026-11-22T00:00:00.000Z'),
    })
    expect(party!.recap.attendees.registered).toBe(1)
    expect(party!.recap.money).toBeDefined()
    expect(await countRows(etiGameSessionsTable)).toBe(0)
    expect(await countRows(etiPlayersTable)).toBe(0)
  })

  it('resets the download counts after the recap kept them', async () => {
    await isolated.db.execute(sql`SET FOREIGN_KEY_CHECKS = 0`)
    await isolated.db.execute(sql`DELETE FROM downloads`)
    await new DownloadsTestRepository(isolated.db).seedEntry({
      name: 'Patch',
      fetchCount: 7,
    })
    await isolated.db.execute(sql`SET FOREIGN_KEY_CHECKS = 1`)

    const { id } = await archiveParty(isolated.db, NEXT_PARTY)

    const party = await new PartiesRepository(isolated.db).findById(id)
    expect(party?.recap.downloads).toEqual([{ name: 'Patch', fetchCount: 7 }])
    const [row] = await isolated.db.select().from(downloadsTable).execute()
    expect(row).toMatchObject({ name: 'Patch', fetchCount: 0 })
  })

  // The settings page saves the days as the ISO time of their midnight UTC.
  it('reads the days the settings page saved', async () => {
    await settings.update('lanPartyStart', '2026-11-20T00:00:00.000Z')
    await settings.update('lanPartyEnd', '2026-11-22T00:00:00.000Z')

    const { id } = await archiveParty(isolated.db, NEXT_PARTY)

    expect(await new PartiesRepository(isolated.db).findById(id)).toMatchObject(
      {
        start: new Date('2026-11-20T00:00:00.000Z'),
        end: new Date('2026-11-22T00:00:00.000Z'),
      },
    )
  })

  it('deletes the simulated users and keeps the real ones', async () => {
    const users = new UsersTestRepository(isolated.db)
    const [{ permissionGroupId }] = await isolated.db
      .select({ permissionGroupId: usersTable.permissionGroupId })
      .from(usersTable)
      .where(eq(usersTable.id, userId))
      .execute()
    const simulated = await users.seedEntry({
      permissionGroupId,
      isSimulated: true,
    })
    const entry = await new TimetableTestRepository(isolated.db).seedEntry()
    await isolated.db
      .insert(balanceCardsTable)
      .values({
        uid: `sim-${simulated.id}`,
        userId: simulated.id,
        linkedAt: new Date(),
      })
      .execute()
    await new BoardPostsTestRepository(isolated.db).seedEntry(simulated.id, {
      kind: BoardPostKind.LEND,
    })
    await isolated.db
      .insert(pushSubscriptionsTable)
      .values({
        userId: simulated.id,
        endpoint: `https://push.example/${simulated.id}`,
        p256dh: 'key',
        auth: 'auth',
        createdAt: new Date(),
      })
      .execute()
    await isolated.db
      .insert(timetableRemindersTable)
      .values({ timetableId: entry.id, userId: simulated.id })
      .execute()

    await expect(archiveParty(isolated.db, NEXT_PARTY)).resolves.toMatchObject({
      id: expect.any(Number) as number,
    })

    const remaining = await isolated.db
      .select({ id: usersTable.id })
      .from(usersTable)
      .where(inArray(usersTable.id, [userId, simulated.id]))
      .execute()
    expect(remaining).toEqual([{ id: userId }])
  })

  it('deletes the simulated game servers and keeps the real ones', async () => {
    const servers = new GameServersTestRepository(isolated.db)
    const simulated = await servers.seedEntry({ isSimulated: true })
    const real = await servers.seedEntry({ isSimulated: false })
    for (const serverId of [simulated.id, real.id]) {
      await isolated.db
        .insert(gameServersInfoTable)
        .values({ serverId, name: 'Info', map: 'map', maxPlayers: 8 })
        .execute()
      await isolated.db
        .insert(gameServerStatusEventsTable)
        .values({ gameServerId: serverId, online: true, at: new Date() })
        .execute()
    }

    await expect(archiveParty(isolated.db, NEXT_PARTY)).resolves.toMatchObject({
      id: expect.any(Number) as number,
    })

    const remaining = await isolated.db
      .select({ id: gameServersTable.id })
      .from(gameServersTable)
      .where(inArray(gameServersTable.id, [simulated.id, real.id]))
      .execute()
    expect(remaining).toEqual([{ id: real.id }])
    const infos = await isolated.db
      .select({ serverId: gameServersInfoTable.serverId })
      .from(gameServersInfoTable)
      .where(inArray(gameServersInfoTable.serverId, [simulated.id, real.id]))
      .execute()
    expect(infos).toEqual([{ serverId: real.id }])
    const events = await isolated.db
      .select({ gameServerId: gameServerStatusEventsTable.gameServerId })
      .from(gameServerStatusEventsTable)
      .where(
        inArray(gameServerStatusEventsTable.gameServerId, [
          simulated.id,
          real.id,
        ]),
      )
      .execute()
    // the wipe empties the whole status log, so no row of either server is left
    expect(events).toEqual([])
  })

  it('refuses a setting that holds no day and keeps the party', async () => {
    await settings.update('lanPartyEnd', '')

    await expect(archiveParty(isolated.db, NEXT_PARTY)).rejects.toThrow(
      'lanPartyEnd',
    )
    expect(await countRows(partiesTable)).toBe(0)
    expect(await countRows(etiGameSessionsTable)).toBe(1)
    expect(await countRows(etiPlayersTable)).toBe(1)
  })

  it('runs beforeWipe before it empties the tables', async () => {
    let playersAtBeforeWipe = -1
    await archiveParty(isolated.db, NEXT_PARTY, async () => {
      playersAtBeforeWipe = await countRows(etiPlayersTable)
    })

    expect(playersAtBeforeWipe).toBe(1)
    expect(await countRows(etiPlayersTable)).toBe(0)
  })

  it('sets name, lanPartyStart and lanPartyEnd for the next party', async () => {
    await archiveParty(isolated.db, NEXT_PARTY)

    expect(await settings.findValue('name')).toBe('LanLoft 2027')
    expect(await settings.findValue('lanPartyStart')).toBe('2027-03-12')
    expect(await settings.findValue('lanPartyEnd')).toBe('2027-03-14')
    expect(await settings.findValue('language')).toBe('de')
  })

  it('refuses a second archive within a minute', async () => {
    await archiveParty(isolated.db, NEXT_PARTY)

    await expectRefusal(
      archiveParty(isolated.db, { ...NEXT_PARTY, name: 'Twice' }),
      ErrorCodes.partyJustArchived,
    )
    expect(await countRows(partiesTable)).toBe(1)
    expect(await settings.findValue('name')).toBe('LanLoft 2027')
  })

  // Two connections like two requests of the pool: the second waits for the lock of the first and then sees its row
  it('refuses one of two archives sent at once', async () => {
    const other = await isolated.connect()

    const results = await Promise.allSettled([
      archiveParty(isolated.db, NEXT_PARTY),
      archiveParty(other, NEXT_PARTY),
    ])

    expect(results.map((result) => result.status).sort()).toEqual([
      'fulfilled',
      'rejected',
    ])
    const refused = results.find((result) => result.status === 'rejected')
    expect(refused?.reason).toEqual(
      new PartyArchiveError(ErrorCodes.partyJustArchived),
    )
    expect(await countRows(partiesTable)).toBe(1)
  })

  it('archives again once the last archive is a minute old', async () => {
    const { id } = await archiveParty(isolated.db, NEXT_PARTY)
    // The database's clock wrote createdAt, so the spec ages the row with it too
    await isolated.db
      .update(partiesTable)
      .set({ createdAt: sql`NOW() - INTERVAL 61 SECOND` })
      .where(eq(partiesTable.id, id))
      .execute()

    await archiveParty(isolated.db, { ...NEXT_PARTY, name: 'LanLoft 2028' })

    expect(await countRows(partiesTable)).toBe(2)
  })

  it('refuses open money without acceptOpenMoney', async () => {
    await balances.seedTransaction(userId, 500, BalanceTransactionKind.TOP_UP)

    await expectRefusal(
      archiveParty(isolated.db, NEXT_PARTY),
      ErrorCodes.partyOpenMoney,
    )
    expect(await countRows(partiesTable)).toBe(0)
    expect(await countRows(balanceTransactionsTable)).toBe(1)

    const { id } = await archiveParty(isolated.db, {
      ...NEXT_PARTY,
      acceptOpenMoney: true,
    })

    const party = await new PartiesRepository(isolated.db).findById(id)
    expect(party!.recap.money!.balance.outstanding).toBe(500)
    expect(await countRows(balanceTransactionsTable)).toBe(0)
  })

  // A host who spent the credit of a food run that was canceled since owes it, so the balances net to 0 while one
  // attendee still holds money; the archive must see both.
  it('refuses a balance and a debt that net to 0 without acceptOpenMoney', async () => {
    const debtorGroup = await new PermissionGroupsTestRepository(
      isolated.db,
    ).seedEntry()
    const debtorId = (
      await new UsersTestRepository(isolated.db).seedEntry({
        permissionGroupId: debtorGroup.id,
      })
    ).id
    await balances.seedTransaction(userId, 2200, BalanceTransactionKind.TOP_UP)
    await balances.seedTransaction(
      debtorId,
      -2200,
      BalanceTransactionKind.FOOD_RUN_REFUND,
    )

    await expectRefusal(
      archiveParty(isolated.db, NEXT_PARTY),
      ErrorCodes.partyOpenMoney,
    )
    expect(await countRows(partiesTable)).toBe(0)
    expect(await countRows(balanceTransactionsTable)).toBe(2)

    const { id } = await archiveParty(isolated.db, {
      ...NEXT_PARTY,
      acceptOpenMoney: true,
    })

    const party = await new PartiesRepository(isolated.db).findById(id)
    expect(party!.recap.money!.balance).toMatchObject({
      outstanding: 2200,
      debt: 2200,
    })
  })

  // A done order nobody paid is open money too, even when no balance is outstanding.
  it('refuses an unpaid order without acceptOpenMoney', async () => {
    const catalog = new OrderCatalogTestRepository(isolated.db)
    const paymentMethodId = await catalog.seedPaymentMethod()
    const itemId = await catalog.seedItem()
    const { id: orderId } = await new OrdersTestRepository(isolated.db).place(
      userId,
      {
        paymentMethodId,
        note: '',
        lines: [{ kind: OrderLineKind.ITEM, id: itemId, quantity: 2 }],
      },
      new Date(),
    )
    await isolated.db
      .update(ordersTable)
      .set({ status: OrderStatus.DONE, isPaid: false })
      .where(eq(ordersTable.id, orderId))
      .execute()

    const beforeWipe = vi.fn(() => Promise.resolve())
    await expectRefusal(
      archiveParty(isolated.db, NEXT_PARTY, beforeWipe),
      ErrorCodes.partyOpenMoney,
    )
    expect(await countRows(partiesTable)).toBe(0)
    expect(await countRows(ordersTable)).toBe(1)
    expect(beforeWipe).not.toHaveBeenCalled()

    const { id } = await archiveParty(isolated.db, {
      ...NEXT_PARTY,
      acceptOpenMoney: true,
    })

    const party = await new PartiesRepository(isolated.db).findById(id)
    expect(party!.recap.money!.balance.outstanding).toBe(0)
    expect(
      party!.recap.money!.revenue.reduce(
        (sum, row) => sum + row.unpaidTotal,
        0,
      ),
    ).toBe(500)
    expect(await countRows(ordersTable)).toBe(0)
  })

  // An open order may be paid at the counter already, while the revenue counts only the done orders.
  it.each([OrderStatus.ORDERED, OrderStatus.READY])(
    'refuses a paid %s order without acceptOpenMoney',
    async (status) => {
      const catalog = new OrderCatalogTestRepository(isolated.db)
      const paymentMethodId = await catalog.seedPaymentMethod()
      const itemId = await catalog.seedItem()
      const { id: orderId } = await new OrdersTestRepository(isolated.db).place(
        userId,
        {
          paymentMethodId,
          note: '',
          lines: [{ kind: OrderLineKind.ITEM, id: itemId, quantity: 1 }],
        },
        new Date(),
      )
      await isolated.db
        .update(ordersTable)
        .set({ status, isPaid: true })
        .where(eq(ordersTable.id, orderId))
        .execute()

      const beforeWipe = vi.fn(() => Promise.resolve())
      await expectRefusal(
        archiveParty(isolated.db, NEXT_PARTY, beforeWipe),
        ErrorCodes.partyOpenMoney,
      )
      expect(await countRows(partiesTable)).toBe(0)
      expect(await countRows(ordersTable)).toBe(1)
      expect(beforeWipe).not.toHaveBeenCalled()

      await archiveParty(isolated.db, { ...NEXT_PARTY, acceptOpenMoney: true })
      expect(await countRows(ordersTable)).toBe(0)
    },
  )

  it('rolls back everything on failure', async () => {
    await balances.seedTransaction(userId, 500, BalanceTransactionKind.TOP_UP)
    // The settings come last, after the parties row and the wipe
    vi.spyOn(SettingsRepository.prototype, 'update').mockRejectedValue(
      new Error('lost the connection'),
    )

    await expect(
      archiveParty(isolated.db, { ...NEXT_PARTY, acceptOpenMoney: true }),
    ).rejects.toThrow('lost the connection')

    expect(await countRows(partiesTable)).toBe(0)
    expect(await countRows(etiGameSessionsTable)).toBe(1)
    expect(await countRows(etiPlayersTable)).toBe(1)
    expect(await countRows(balanceTransactionsTable)).toBe(1)
    expect(await settings.findValue('name')).toBe('LanLoft 2026')
  })

  describe('carrying the timetable and the shifts over', () => {
    const timetable = () => new TimetableTestRepository(isolated.db)
    const shifts = () => new DutyShiftsTestRepository(isolated.db)
    const readTimetable = async () =>
      await isolated.db
        .select()
        .from(timetableTable)
        .orderBy(asc(timetableTable.start))
        .execute()
    const readShifts = async () =>
      await isolated.db
        .select()
        .from(dutyShiftsTable)
        .orderBy(asc(dutyShiftsTable.start))
        .execute()

    const startParty = async (start: string, end: string) => {
      await settings.update('lanPartyStart', start)
      await settings.update('lanPartyEnd', end)
    }

    it("carries the timetable over to the next party's dates", async () => {
      await startParty('2026-05-01', '2026-05-03')
      await timetable().seedEntry({
        title: 'Opening',
        details: 'In the hall',
        start: new Date('2026-05-02T16:00:00.000Z'),
        end: new Date('2026-05-02T17:30:00.000Z'),
      })

      const result = await archiveParty(isolated.db, {
        ...NEXT_PARTY,
        start: '2026-05-15',
        end: '2026-05-17',
      })

      const entries = await readTimetable()
      expect(entries).toHaveLength(1)
      expect(entries[0]).toMatchObject({
        title: 'Opening',
        details: 'In the hall',
        start: new Date('2026-05-16T16:00:00.000Z'),
        end: new Date('2026-05-16T17:30:00.000Z'),
      })
      expect(result.carriedOver.timetable).toBe(1)
      expect(result.leftOut).toEqual([])
    })

    it('carries the shifts over without holder and offer', async () => {
      await startParty('2026-05-01', '2026-05-03')
      await shifts().seedEntry({
        title: 'Bar',
        userId,
        note: 'Bring the key',
        start: new Date('2026-05-02T10:00:00.000Z'),
        end: new Date('2026-05-02T12:00:00.000Z'),
      })
      await shifts().seedEntry({
        title: 'Door',
        userId,
        offeredAt: new Date('2026-05-01T08:00:00.000Z'),
        start: new Date('2026-05-02T12:00:00.000Z'),
        end: new Date('2026-05-02T14:00:00.000Z'),
      })

      const result = await archiveParty(isolated.db, {
        ...NEXT_PARTY,
        start: '2026-05-15',
        end: '2026-05-17',
      })

      const carried = await readShifts()
      expect(carried).toHaveLength(2)
      expect(carried.map((shift) => shift.userId)).toEqual([null, null])
      expect(carried.map((shift) => shift.offeredAt)).toEqual([null, null])
      expect(carried[0]).toMatchObject({
        title: 'Bar',
        note: 'Bring the key',
        start: new Date('2026-05-16T10:00:00.000Z'),
      })
      expect(carried[1]).toMatchObject({ title: 'Door', note: null })
      expect(result.carriedOver).toEqual({
        timetable: 0,
        dutyShifts: 2,
        dutySeries: 0,
      })
    })

    it('leaves out what falls after a shorter party and lists it', async () => {
      // Friday to Sunday, followed by a party from Friday to Saturday
      await startParty('2026-05-01', '2026-05-03')
      await timetable().seedEntry({
        title: 'Friday',
        start: new Date('2026-05-01T18:00:00.000Z'),
        end: new Date('2026-05-01T19:00:00.000Z'),
      })
      await timetable().seedEntry({
        title: 'Sunday',
        start: new Date('2026-05-03T10:00:00.000Z'),
        end: new Date('2026-05-03T11:00:00.000Z'),
      })

      const result = await archiveParty(isolated.db, {
        ...NEXT_PARTY,
        start: '2026-05-15',
        end: '2026-05-16',
      })

      expect((await readTimetable()).map((entry) => entry.title)).toEqual([
        'Friday',
      ])
      expect(result.carriedOver.timetable).toBe(1)
      expect(result.leftOut).toEqual([
        {
          kind: 'timetable',
          title: 'Sunday',
          start: new Date('2026-05-17T10:00:00.000Z'),
          count: 1,
        },
      ])
    })

    it("keeps an entry that lay after the old party's end", async () => {
      await startParty('2026-05-01', '2026-05-03')
      await timetable().seedEntry({
        title: 'Teardown',
        start: new Date('2026-05-04T10:00:00.000Z'),
        end: new Date('2026-05-04T12:00:00.000Z'),
      })

      const result = await archiveParty(isolated.db, {
        ...NEXT_PARTY,
        start: '2026-05-15',
        end: '2026-05-17',
      })

      expect(await readTimetable()).toMatchObject([
        { title: 'Teardown', start: new Date('2026-05-18T10:00:00.000Z') },
      ])
      expect(result.leftOut).toEqual([])
    })

    it('keeps the local time across a change of the clocks', async () => {
      await startParty('2027-03-19', '2027-03-21')
      await timetable().seedEntry({
        title: 'Evening',
        start: new Date('2027-03-20T17:00:00.000Z'),
        end: new Date('2027-03-20T18:00:00.000Z'),
      })

      await archiveParty(isolated.db, {
        ...NEXT_PARTY,
        start: '2027-04-02',
        end: '2027-04-04',
      })

      // 18:00 in Berlin is 17:00 UTC before the change and 16:00 UTC after it
      expect(await readTimetable()).toMatchObject([
        { start: new Date('2027-04-03T16:00:00.000Z') },
      ])
    })

    const seedSeries = async (
      series: Partial<typeof dutyShiftSeriesTable.$inferInsert>,
    ) => {
      const created = await isolated.db
        .insert(dutyShiftSeriesTable)
        .values({
          title: 'Bar',
          note: null,
          firstStart: new Date('2026-05-01T16:00:00.000Z'),
          lastStart: new Date('2026-05-02T04:00:00.000Z'),
          durationMinutes: 240,
          intervalMinutes: 240,
          ...series,
        })
        .execute()
      return created[0].insertId
    }

    it('carries a series over as a series', async () => {
      await startParty('2026-05-01', '2026-05-03')
      // Four shifts every 4 hours from Friday 18:00: two held, one deleted by hand
      const seriesId = await seedSeries({ note: 'Bring the key' })
      await shifts().seedEntry({
        title: 'Bar',
        userId,
        seriesId,
        start: new Date('2026-05-01T16:00:00.000Z'),
        end: new Date('2026-05-01T20:00:00.000Z'),
      })
      await shifts().seedEntry({
        title: 'Bar',
        userId,
        seriesId,
        offeredAt: new Date('2026-05-01T08:00:00.000Z'),
        start: new Date('2026-05-01T20:00:00.000Z'),
        end: new Date('2026-05-02T00:00:00.000Z'),
      })
      await shifts().seedEntry({
        title: 'Bar',
        seriesId,
        start: new Date('2026-05-02T04:00:00.000Z'),
        end: new Date('2026-05-02T08:00:00.000Z'),
      })
      await shifts().seedEntry({
        title: 'Single',
        start: new Date('2026-05-02T10:00:00.000Z'),
        end: new Date('2026-05-02T12:00:00.000Z'),
      })

      const result = await archiveParty(isolated.db, {
        ...NEXT_PARTY,
        start: '2026-05-15',
        end: '2026-05-17',
      })

      const allSeries = await isolated.db.select().from(dutyShiftSeriesTable)
      expect(allSeries).toHaveLength(1)
      expect(allSeries[0]).toMatchObject({
        title: 'Bar',
        note: 'Bring the key',
        firstStart: new Date('2026-05-15T16:00:00.000Z'),
        lastStart: new Date('2026-05-16T04:00:00.000Z'),
        durationMinutes: 240,
        intervalMinutes: 240,
      })
      const carried = (await readShifts()).filter(
        (shift) => shift.seriesId !== null,
      )
      expect(carried.map((shift) => shift.start)).toEqual([
        new Date('2026-05-15T16:00:00.000Z'),
        new Date('2026-05-15T20:00:00.000Z'),
        new Date('2026-05-16T00:00:00.000Z'),
        new Date('2026-05-16T04:00:00.000Z'),
      ])
      expect(carried.map((shift) => shift.seriesId)).toEqual([
        allSeries[0]?.id,
        allSeries[0]?.id,
        allSeries[0]?.id,
        allSeries[0]?.id,
      ])
      expect(carried.map((shift) => shift.userId)).toEqual([
        null,
        null,
        null,
        null,
      ])
      expect(carried.map((shift) => shift.offeredAt)).toEqual([
        null,
        null,
        null,
        null,
      ])
      expect(result.carriedOver).toEqual({
        timetable: 0,
        dutyShifts: 1,
        dutySeries: 1,
      })
      expect(result.leftOut).toEqual([])
    })

    it('does not bring back a deleted series and carries its kept shifts once', async () => {
      await startParty('2026-05-01', '2026-05-03')
      const repository = new DutyShiftsRepository(isolated.db)
      // Four shifts every 4 hours from Friday 18:00, deleted once the first two had started
      const seriesId = await repository.createSeries(
        {
          title: 'Bar',
          note: null,
          firstStart: new Date('2026-05-01T16:00:00.000Z'),
          lastStart: new Date('2026-05-02T04:00:00.000Z'),
          durationMinutes: 240,
          intervalMinutes: 240,
        },
        [
          ['2026-05-01T16:00:00.000Z', '2026-05-01T20:00:00.000Z'],
          ['2026-05-01T20:00:00.000Z', '2026-05-02T00:00:00.000Z'],
          ['2026-05-02T00:00:00.000Z', '2026-05-02T04:00:00.000Z'],
          ['2026-05-02T04:00:00.000Z', '2026-05-02T08:00:00.000Z'],
        ].map(([start, end]) => ({
          start: new Date(start),
          end: new Date(end),
        })),
      )
      await repository.removeSeries(
        seriesId,
        new Date('2026-05-01T22:00:00.000Z'),
        false,
      )

      const result = await archiveParty(isolated.db, {
        ...NEXT_PARTY,
        start: '2026-05-15',
        end: '2026-05-17',
      })

      expect(await isolated.db.select().from(dutyShiftSeriesTable)).toEqual([])
      expect(await readShifts()).toMatchObject([
        { start: new Date('2026-05-15T16:00:00.000Z'), seriesId: null },
        { start: new Date('2026-05-15T20:00:00.000Z'), seriesId: null },
      ])
      expect(result.carriedOver).toEqual({
        timetable: 0,
        dutyShifts: 2,
        dutySeries: 0,
      })
    })

    it('cuts a series that runs past a shorter party', async () => {
      // Friday to Sunday, followed by a party from Friday to Saturday
      await startParty('2026-05-01', '2026-05-03')
      // Five shifts every 12 hours from Friday 18:00, the last two end after Saturday
      await seedSeries({
        title: 'Long',
        lastStart: new Date('2026-05-03T16:00:00.000Z'),
        intervalMinutes: 720,
      })
      // A series that lies on Sunday alone has no shift left
      await seedSeries({
        title: 'Sunday',
        firstStart: new Date('2026-05-03T08:00:00.000Z'),
        lastStart: new Date('2026-05-03T12:00:00.000Z'),
      })

      const result = await archiveParty(isolated.db, {
        ...NEXT_PARTY,
        start: '2026-05-15',
        end: '2026-05-16',
      })

      const allSeries = await isolated.db.select().from(dutyShiftSeriesTable)
      expect(allSeries.map((series) => series.title)).toEqual(['Long'])
      expect(allSeries[0]?.lastStart).toEqual(
        new Date('2026-05-16T16:00:00.000Z'),
      )
      expect(await readShifts()).toHaveLength(3)
      expect(result.carriedOver.dutySeries).toBe(1)
      expect(result.leftOut).toEqual([
        {
          kind: 'dutySeries',
          title: 'Long',
          start: new Date('2026-05-17T04:00:00.000Z'),
          count: 2,
        },
        {
          kind: 'dutySeries',
          title: 'Sunday',
          start: new Date('2026-05-17T08:00:00.000Z'),
          count: 2,
        },
      ])
    })

    it('cuts the last shift of a series that runs over midnight into the day after a shorter party', async () => {
      await startParty('2026-05-01', '2026-05-03')
      // Every 4 hours from Friday 18:00, the last shift from Saturday 22:00 to Sunday 02:00
      await seedSeries({
        title: 'Night',
        lastStart: new Date('2026-05-02T20:00:00.000Z'),
      })

      const result = await archiveParty(isolated.db, {
        ...NEXT_PARTY,
        start: '2026-05-15',
        end: '2026-05-16',
      })

      const allSeries = await isolated.db.select().from(dutyShiftSeriesTable)
      expect(allSeries[0]?.lastStart).toEqual(
        new Date('2026-05-16T16:00:00.000Z'),
      )
      expect(await readShifts()).toHaveLength(7)
      expect(result.leftOut).toEqual([
        {
          kind: 'dutySeries',
          title: 'Night',
          start: new Date('2026-05-16T20:00:00.000Z'),
          count: 1,
        },
      ])
    })

    it("keeps the shifts of a series that lay after the old party's end", async () => {
      // The party was shortened after the series was made, so its last shift ends after the end
      await startParty('2026-05-01', '2026-05-02')
      await seedSeries({
        title: 'Late',
        lastStart: new Date('2026-05-02T20:00:00.000Z'),
      })

      const result = await archiveParty(isolated.db, {
        ...NEXT_PARTY,
        start: '2026-05-15',
        end: '2026-05-16',
      })

      expect(await readShifts()).toHaveLength(8)
      expect(result.leftOut).toEqual([])
    })

    it('leaves out a single duty shift that falls after a shorter party', async () => {
      await startParty('2026-05-01', '2026-05-03')
      await shifts().seedEntry({
        title: 'Friday',
        start: new Date('2026-05-01T18:00:00.000Z'),
        end: new Date('2026-05-01T20:00:00.000Z'),
      })
      await shifts().seedEntry({
        title: 'Sunday',
        start: new Date('2026-05-03T10:00:00.000Z'),
        end: new Date('2026-05-03T12:00:00.000Z'),
      })

      const result = await archiveParty(isolated.db, {
        ...NEXT_PARTY,
        start: '2026-05-15',
        end: '2026-05-16',
      })

      expect((await readShifts()).map((shift) => shift.title)).toEqual([
        'Friday',
      ])
      expect(result.carriedOver.dutyShifts).toBe(1)
      expect(result.leftOut).toEqual([
        {
          kind: 'dutyShift',
          title: 'Sunday',
          start: new Date('2026-05-17T10:00:00.000Z'),
          count: 1,
        },
      ])
    })

    it('keeps the local time of a series across a change of the clocks', async () => {
      await startParty('2027-03-19', '2027-03-21')
      // One shift a day at 18:00 Berlin time, which is 17:00 UTC before the change
      await seedSeries({
        title: 'Daily',
        firstStart: new Date('2027-03-19T17:00:00.000Z'),
        lastStart: new Date('2027-03-20T17:00:00.000Z'),
        durationMinutes: 60,
        intervalMinutes: 1440,
      })

      await archiveParty(isolated.db, {
        ...NEXT_PARTY,
        start: '2027-04-02',
        end: '2027-04-04',
      })

      expect((await readShifts()).map((shift) => shift.start)).toEqual([
        new Date('2027-04-02T16:00:00.000Z'),
        new Date('2027-04-03T16:00:00.000Z'),
      ])
    })

    it('rolls back what the carry-over already wrote when it fails', async () => {
      await timetable().seedEntry({ title: 'Opening' })
      vi.spyOn(carryOver, 'writeCarryOver').mockImplementation(async (tx) => {
        await tx
          .insert(timetableTable)
          .values({
            title: 'Partial',
            start: new Date('2026-12-01T10:00:00.000Z'),
            end: new Date('2026-12-01T11:00:00.000Z'),
          })
          .execute()
        throw new Error('lost the connection')
      })

      await expect(archiveParty(isolated.db, NEXT_PARTY)).rejects.toThrow(
        'lost the connection',
      )

      expect(await readTimetable()).toMatchObject([{ title: 'Opening' }])
    })

    it('rolls back the archive when the carry-over fails', async () => {
      await timetable().seedEntry({ title: 'Opening' })
      vi.spyOn(carryOver, 'writeCarryOver').mockRejectedValue(
        new Error('lost the connection'),
      )

      await expect(archiveParty(isolated.db, NEXT_PARTY)).rejects.toThrow(
        'lost the connection',
      )

      expect(await countRows(partiesTable)).toBe(0)
      expect(await settings.findValue('name')).toBe('LanLoft 2026')
      expect(await settings.findValue('lanPartyStart')).toBe('2026-11-20')
      expect(await readTimetable()).toMatchObject([{ title: 'Opening' }])
    })
  })

  const readFirstRow = async (
    db: MySql2Database,
    query: SQL,
  ): Promise<Record<string, unknown> | undefined> => {
    const [rows] = await db.execute(query)
    const first: unknown = Array.isArray(rows) ? rows.at(0) : undefined
    return typeof first === 'object' && first !== null
      ? Object.fromEntries(Object.entries(first))
      : undefined
  }

  // Waits until the transaction of the connection with this thread id waits for a lock. InnoDB refreshes the table
  // only when nobody read it for 0.1 s, so it is read more rarely than that.
  const waitForLockWait = async (threadId: number) => {
    const watcher = await isolated.connect()
    const deadline = Date.now() + 3000
    while (Date.now() < deadline) {
      const row = await readFirstRow(
        watcher,
        sql`SELECT trx_state FROM information_schema.INNODB_TRX WHERE trx_mysql_thread_id = ${threadId}`,
      )
      if (row?.trx_state === 'LOCK WAIT') {
        return
      }
      await new Promise((resolve) => setTimeout(resolve, 200))
    }
    throw new Error(
      `The transaction of thread ${threadId} never waited for a lock`,
    )
  }

  // A connection of its own for a write next to the archive, as the archive's transaction holds the spec's one
  const connectSaver = async () => {
    const db = await isolated.connect()
    const row = await readFirstRow(db, sql`SELECT CONNECTION_ID() AS id`)
    return { db, threadId: Number(row?.id) }
  }

  describe('next to a write into a wiped table', () => {
    // Runs write on a connection of its own once the archive has wiped the party and before it commits, and resolves
    // with the archive, whether the write was still waiting at the archive's last statement, and the write's own
    // result. The check runs inside the transaction: once the commit frees the locks, the write may finish before the
    // archive's promise does on a busy machine.
    const archiveDuringWrite = async <T>(
      write: (db: MySql2Database) => Promise<T>,
    ) => {
      const writer = await connectSaver()
      const original = carryOver.writeCarryOver
      const pending: { result?: Promise<T> } = {}
      const state = { isWritten: false, wasWaiting: false }
      vi.spyOn(carryOver, 'writeCarryOver').mockImplementation(
        async (...args) => {
          pending.result = write(writer.db).finally(() => {
            state.isWritten = true
          })
          await waitForLockWait(writer.threadId)
          const result = await original(...args)
          state.wasWaiting = !state.isWritten
          return result
        },
      )
      const archive = await archiveParty(isolated.db, NEXT_PARTY)
      const { wasWaiting } = state
      const written = await pending.result
      return { archive, wasWaiting, written }
    }

    // Under read committed the click would commit behind the wipe's delete and outlive the archive as a click of the
    // party just archived; the wipe's locks keep it waiting until the commit, so it counts for the next party.
    it('makes a write into a table the wipe emptied wait for the commit', async () => {
      const sponsor = await new SponsorsTestRepository(isolated.db).seedEntry({
        name: 'Clicked during the archive',
      })
      const clicks = new SponsorClicksRepository(isolated.db)
      await clicks.count(sponsor.id)
      await clicks.count(sponsor.id)

      const { archive, wasWaiting, written } = await archiveDuringWrite(
        async (db) => await new SponsorClicksRepository(db).count(sponsor.id),
      )

      expect(wasWaiting).toBe(true)
      expect(written).toBe(true)
      const party = await new PartiesRepository(isolated.db).findById(
        archive.id,
      )
      expect(party?.recap.sponsorClicks).toContainEqual({
        name: 'Clicked during the archive',
        clicks: 2,
      })
      expect(await clicks.list()).toEqual([{ sponsorId: sponsor.id, count: 1 }])
    })

    // The wipe reads the custom panels and the setting that names them after the snapshot of the recap was taken. A
    // plain read there would see the snapshot and write an older setting over a save committed meanwhile.
    it('keeps a screen setting saved after the recap was read', async () => {
      const panels = new ScreenPanelsTestRepository(isolated.db)
      await panels.deleteAll()
      const panel = await panels.seedEntry()
      await settings.seedEntry({
        name: 'screenPanels',
        value: `clock,custom:${panel.id}`,
      })
      const other = await isolated.connect()

      await archiveParty(isolated.db, NEXT_PARTY, async () => {
        await new SettingsRepository(other).update(
          'screenPanels',
          `poll,custom:${panel.id},clock`,
        )
      })

      expect(await settings.findValue('screenPanels')).toBe('poll,clock')
      expect(await panels.list()).toEqual([])
    })
  })

  describe('next to a settings save', () => {
    // Starts the save while the archive holds the lock of name and waits until the save waits for a lock too
    const archiveDuringSave = async (body: Record<string, string>) => {
      const saver = await connectSaver()
      const saved: { result?: Promise<string> } = {}
      const archived = archiveParty(isolated.db, NEXT_PARTY, async () => {
        saved.result = saveSettings(saver.db, body, [])
        await waitForLockWait(saver.threadId)
      })
      const archive = await archived
      const savedResult = await saved.result
      return { archive, saved: savedResult }
    }

    // The archive locks name, then screenPanels (the wipe drops the custom panels from it), then lanPartyStart. A
    // save whose body names lanPartyStart and screenPanels before name would hold those two while it waits for name,
    // and the archive would wait for them: a deadlock that rolls one of them back. The save takes name first instead.
    it('lets a save that arrives during the archive wait for it instead of deadlocking', async () => {
      const panels = new ScreenPanelsTestRepository(isolated.db)
      await panels.deleteAll()
      const panel = await panels.seedEntry()
      await settings.seedEntry({
        name: 'screenPanels',
        value: `clock,custom:${panel.id}`,
      })

      const { archive, saved } = await archiveDuringSave({
        lanPartyStart: '2027-01-01',
        screenPanels: `custom:${panel.id}`,
        name: 'Saved meanwhile',
      })

      expect(archive.id).toEqual(expect.any(Number))
      // The save ran after the archive committed, which had deleted the panel it names, so it saved nothing
      expect(saved).toBe('screenPanelUnknown')
      expect(await settings.findValue('name')).toBe(NEXT_PARTY.name)
      expect(await settings.findValue('lanPartyStart')).toBe(NEXT_PARTY.start)
      expect(await settings.findValue('screenPanels')).toBe('clock')
    })

    it('saves once the archive committed when nothing refuses the save', async () => {
      const { saved } = await archiveDuringSave({
        lanPartyEnd: '2027-03-15',
        name: 'Saved meanwhile',
      })

      expect(saved).toBe('saved')
      expect(await settings.findValue('name')).toBe('Saved meanwhile')
      expect(await settings.findValue('lanPartyEnd')).toBe('2027-03-15')
    })
  })
})

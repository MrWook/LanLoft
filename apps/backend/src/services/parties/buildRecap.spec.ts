import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { eq, sql } from 'drizzle-orm'
import {
  OrderLineKind,
  OrderStatus,
  BalanceTransactionKind,
} from '@repo/shared/src/api/general/orders/orderTypes'
import {
  TournamentMatchStatus,
  TournamentMode,
  TournamentStatus,
  TournamentTeamStatus,
} from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import { UserStatus } from '@repo/shared/src/api/typeList.schema'
import { PARTY_RECAP_VERSION } from '@repo/shared/src/api/general/parties/partyRecap.schema'
import buildRecap from './buildRecap'
import BalanceRepository from '~/src/db/repository/Balance'
import OrdersRepository from '~/src/db/repository/Orders'
import itemsTable from '~/src/db/schema/orders/items'
import ordersTable from '~/src/db/schema/orders/orders'
import pollVotesTable from '~/src/db/schema/poll/pollVotes'
import UsersTestRepository from '~/tests/db/repositories/UsersTest'
import PermissionGroupsTestRepository from '~/tests/db/repositories/PermissionGroupsTest'
import EtiPlayersTestRepository from '~/tests/db/repositories/EtiPlayersTest'
import EtiGameSessionsTestRepository from '~/tests/db/repositories/EtiGameSessionsTest'
import GamesTestRepository from '~/tests/db/repositories/GamesTest'
import TournamentTestRepository from '~/tests/db/repositories/TournamentTest'
import DownloadsTestRepository from '~/tests/db/repositories/DownloadsTest'
import SponsorsTestRepository from '~/tests/db/repositories/SponsorsTest'
import FeedbackTestRepository from '~/tests/db/repositories/FeedbackTest'
import SponsorClicksRepository from '~/src/db/repository/SponsorClicks'
import PollTestRepository from '~/tests/db/repositories/PollTest'
import OrderCatalogTestRepository from '~/tests/db/repositories/OrderCatalogTest'
import OrdersTestRepository from '~/tests/db/repositories/OrdersTest'
import BalanceTestRepository from '~/tests/db/repositories/BalanceTest'
import createIsolatedDatabase, {
  ISOLATED_DATABASE_TIMEOUT,
  type IsolatedDatabase,
} from '~/tests/setup/createIsolatedDatabase'

const NOW = new Date('2026-05-01T12:00:00.000Z')

// The spec runs on a database of its own, since the recap counts whole tables, which the specs on the shared one would
// disturb.
describe('buildRecap', () => {
  let isolated: IsolatedDatabase
  let users: UsersTestRepository
  let games: GamesTestRepository
  let players: EtiPlayersTestRepository
  let sessions: EtiGameSessionsTestRepository
  let tournaments: TournamentTestRepository
  let polls: PollTestRepository
  let sponsors: SponsorsTestRepository
  let downloads: DownloadsTestRepository
  let feedback: FeedbackTestRepository
  let catalog: OrderCatalogTestRepository
  let orders: OrdersTestRepository
  let balances: BalanceTestRepository
  let permissionGroupId: number

  const seedUser = async (
    overwrite?: Parameters<UsersTestRepository['seedEntry']>[0],
  ) => await users.seedEntry({ permissionGroupId, ...overwrite })

  // It empties the tables the recap reads, so every test starts from an empty party.
  const wipe = async () => {
    await isolated.db.execute(sql`SET FOREIGN_KEY_CHECKS = 0`)
    for (const table of [
      'etiGameSessions',
      'etiPlayers',
      'games',
      'tournamentMatchTeams',
      'tournamentMatches',
      'tournamentTeamMembers',
      'tournamentTeams',
      'tournaments',
      'balanceCards',
      'pollVotes',
      'pollItems',
      'poll',
      'balanceTransactions',
      'orderItems',
      'orders',
      'itemGroupAssociations',
      'itemGroups',
      'items',
      'paymentMethods',
      'downloads',
      'sponsorClicks',
      'feedback',
      'sponsors',
      'users',
    ]) {
      await isolated.db.execute(sql.raw(`DELETE FROM \`${table}\``))
    }
    await isolated.db.execute(sql`SET FOREIGN_KEY_CHECKS = 1`)
  }

  const seedOrder = async (
    userId: number,
    paymentMethodId: number,
    lines: { itemId: number; quantity: number }[],
    status: OrderStatus,
    isPaid = true,
  ) => {
    const { id } = await orders.place(
      userId,
      {
        paymentMethodId,
        note: '',
        lines: lines.map((line) => ({
          kind: OrderLineKind.ITEM,
          id: line.itemId,
          quantity: line.quantity,
        })),
      },
      NOW,
    )
    await isolated.db
      .update(ordersTable)
      .set({ status, isPaid })
      .where(eq(ordersTable.id, id))
      .execute()
    return id
  }

  // A finished single elimination of four teams has the final 1 vs 2 and the two semi finals, whose losers leave on
  // place 3.
  const seedFinishedCup = async (
    name: string,
    teamNames: [string, string, string, string],
    status = TournamentStatus.DONE,
    gameName: string | null = null,
  ) => {
    const tournament = await tournaments.seedEntry({
      name,
      status,
      gameName,
      teamSize: 1,
    })
    const [first, second, third, fourth] = await Promise.all(
      teamNames.map((teamName, index) =>
        tournaments.seedTeam(
          tournament.id,
          {
            name: teamName,
            seed: index + 1,
            status: TournamentTeamStatus.PLAYING,
          },
          [{ guestName: `guest of ${teamName}` }],
        ),
      ),
    )
    const final = await tournaments.seedMatch(
      tournament.id,
      {
        round: 2,
        status: TournamentMatchStatus.DONE,
        placeFrom: 1,
      },
      [
        { teamId: first.id, rank: 1 },
        { teamId: second.id, rank: 2 },
      ],
    )
    await tournaments.seedMatch(
      tournament.id,
      {
        round: 1,
        position: 0,
        status: TournamentMatchStatus.DONE,
        nextMatchId: final.id,
        nextSlot: 0,
        placeFrom: 3,
      },
      [
        { teamId: first.id, rank: 1 },
        { teamId: third.id, rank: 2 },
      ],
    )
    await tournaments.seedMatch(
      tournament.id,
      {
        round: 1,
        position: 1,
        status: TournamentMatchStatus.DONE,
        nextMatchId: final.id,
        nextSlot: 1,
        placeFrom: 3,
      },
      [
        { teamId: second.id, rank: 1 },
        { teamId: fourth.id, rank: 2 },
      ],
    )
    return tournament
  }

  beforeAll(async () => {
    isolated = await createIsolatedDatabase()
    const { db } = isolated
    users = new UsersTestRepository(db)
    games = new GamesTestRepository(db)
    players = new EtiPlayersTestRepository(db)
    sessions = new EtiGameSessionsTestRepository(db)
    tournaments = new TournamentTestRepository(db)
    polls = new PollTestRepository(db)
    sponsors = new SponsorsTestRepository(db)
    downloads = new DownloadsTestRepository(db)
    feedback = new FeedbackTestRepository(db)
    catalog = new OrderCatalogTestRepository(db)
    orders = new OrdersTestRepository(db)
    balances = new BalanceTestRepository(db)
    permissionGroupId = (
      await new PermissionGroupsTestRepository(db).seedEntry()
    ).id
  }, ISOLATED_DATABASE_TIMEOUT)

  beforeEach(wipe)

  afterAll(async () => {
    await isolated.stop()
  })

  it('builds an empty recap', async () => {
    expect(await buildRecap(isolated.db)).toEqual({
      version: PARTY_RECAP_VERSION,
      topGames: [],
      tournaments: [],
      polls: [],
      sponsors: [],
      sponsorClicks: [],
      downloads: [],
      ratings: {
        food: { average: null, count: 0 },
        network: { average: null, count: 0 },
        organisation: { average: null, count: 0 },
        overall: { average: null, count: 0 },
      },
      orders: { count: 0, topItems: [] },
      money: {
        itemTotals: [],
        revenue: [],
        discounts: [],
        totalGiven: 0,
        balance: { topUps: 0, payouts: 0, spent: 0, outstanding: 0, debt: 0 },
      },
      attendees: { registered: 0, checkedIn: 0 },
    })
  })

  // One player of a name, with a session in each game given: ended ones first, then open ones.
  const play = async (
    name: string,
    etiGameId: string,
    endedAt: Date | null = null,
  ) => {
    const { id } = await players.seedEntry({ name })
    await sessions.seedEntry({ playerId: id, etiGameId, endedAt })
    return id
  }

  it('counts distinct ETI players per game', async () => {
    await games.seedEntry({ name: 'Quake', etiId: 'quake' })
    await games.seedEntry({ name: 'Doom', etiId: 'doom' })
    const anna = await play('anna', 'quake')
    const ben = await play('ben', 'quake')
    // A second session of the same player does not count twice.
    await sessions.seedEntry({
      playerId: ben,
      etiGameId: 'quake',
      endedAt: new Date(),
    })
    await sessions.seedEntry({ playerId: anna, etiGameId: 'doom' })
    // A game ETI reported that nobody added is no game of the recap.
    await sessions.seedEntry({ playerId: anna, etiGameId: 'unknown' })

    expect((await buildRecap(isolated.db)).topGames).toEqual([
      { name: 'Quake', players: 2 },
      { name: 'Doom', players: 1 },
    ])
  })

  it('should count a player once per game over ended and open sessions', async () => {
    await games.seedEntry({ name: 'Quake', etiId: 'quake' })
    await games.seedEntry({ name: 'Doom', etiId: 'doom' })
    const anna = await play('anna', 'quake', new Date())
    await play('ben', 'quake', new Date())
    await sessions.seedEntry({ playerId: anna, etiGameId: 'quake' })
    await sessions.seedEntry({ playerId: anna, etiGameId: 'doom' })

    expect((await buildRecap(isolated.db)).topGames).toEqual([
      { name: 'Quake', players: 2 },
      { name: 'Doom', players: 1 },
    ])
  })

  it('keeps the ten most played games', async () => {
    for (let index = 0; index < 12; index += 1) {
      await games.seedEntry({ name: `Game ${index}`, etiId: `game${index}` })
      for (let player = 0; player <= index; player += 1) {
        await play(`player${player}`, `game${index}`)
      }
    }

    const { topGames } = await buildRecap(isolated.db)

    expect(topGames).toHaveLength(10)
    expect(topGames[0]).toEqual({ name: 'Game 11', players: 12 })
    expect(topGames[9]).toEqual({ name: 'Game 2', players: 3 })
  })

  it('podium of finished tournaments only, in place order', async () => {
    await games.seedEntry({ name: 'Quake', etiId: 'quake' })
    await seedFinishedCup(
      'Quake Cup',
      ['Winners', 'Runners-up', 'Semi A', 'Semi B'],
      TournamentStatus.DONE,
      'Quake',
    )
    await seedFinishedCup(
      'Still running',
      ['W2', 'R2', 'S2a', 'S2b'],
      TournamentStatus.RUNNING,
    )

    const { tournaments: recapTournaments } = await buildRecap(isolated.db)

    expect(recapTournaments).toEqual([
      {
        name: 'Quake Cup',
        game: 'Quake',
        // The two losers of the semi finals share the third place.
        podium: [
          { place: 1, name: 'Winners' },
          { place: 2, name: 'Runners-up' },
          { place: 3, name: 'Semi A' },
          { place: 3, name: 'Semi B' },
        ],
      },
    ])
  })

  it('keeps team names of guests', async () => {
    await seedFinishedCup('Guest Cup', [
      'Guests United',
      'Other',
      'Third',
      'Fourth',
    ])
    expect((await buildRecap(isolated.db)).tournaments[0].podium[0]).toEqual({
      place: 1,
      name: 'Guests United',
    })
  })

  it('lets the teams of a draw share their place', async () => {
    const tournament = await tournaments.seedEntry({
      name: 'League',
      mode: TournamentMode.ROUND_ROBIN,
      status: TournamentStatus.DONE,
      teamSize: 1,
    })
    const [anna, ben, cleo] = await Promise.all(
      ['Anna', 'Ben', 'Cleo'].map((teamName, index) =>
        tournaments.seedTeam(tournament.id, {
          name: teamName,
          seed: index + 1,
          status: TournamentTeamStatus.PLAYING,
        }),
      ),
    )
    // Anna and Ben draw and both beat Cleo by the same score, so nothing tells them apart.
    const results: [number, number, number, number][] = [
      [anna.id, 1, ben.id, 1],
      [anna.id, 2, cleo.id, 0],
      [ben.id, 2, cleo.id, 0],
    ]
    for (const [
      position,
      [home, homeScore, away, awayScore],
    ] of results.entries()) {
      await tournaments.seedMatch(
        tournament.id,
        { position, status: TournamentMatchStatus.DONE },
        [
          {
            teamId: home,
            score: homeScore,
            rank: homeScore >= awayScore ? 1 : 2,
          },
          {
            teamId: away,
            score: awayScore,
            rank: awayScore >= homeScore ? 1 : 2,
          },
        ],
      )
    }

    expect((await buildRecap(isolated.db)).tournaments[0].podium).toEqual([
      { place: 1, name: 'Anna' },
      { place: 1, name: 'Ben' },
      { place: 3, name: 'Cleo' },
    ])
  })

  it('counts poll votes per option', async () => {
    const poll = await polls.seedEntry({ title: 'Best snack?' }, [
      'Pizza',
      'Chips',
      'Nothing',
    ])
    const [pizza, chips] = poll.items
    const voters = await Promise.all([seedUser(), seedUser(), seedUser()])
    await isolated.db
      .insert(pollVotesTable)
      .values([
        { pollId: poll.id, itemId: pizza.id, userId: voters[0].id },
        { pollId: poll.id, itemId: pizza.id, userId: voters[1].id },
        { pollId: poll.id, itemId: chips.id, userId: voters[2].id },
      ])
      .execute()

    expect((await buildRecap(isolated.db)).polls).toEqual([
      {
        question: 'Best snack?',
        options: [
          { label: 'Pizza', votes: 2 },
          { label: 'Chips', votes: 1 },
          { label: 'Nothing', votes: 0 },
        ],
      },
    ])
  })

  it('counts done orders only and the top items', async () => {
    const user = await seedUser()
    const method = await catalog.seedPaymentMethod({ name: 'Cash' })
    const cola = await catalog.seedItem({ name: 'Cola' })
    const chips = await catalog.seedItem({ name: 'Chips' })
    const names = [] as string[]
    for (let index = 0; index < 6; index += 1) {
      const name = `Extra ${index}`
      names.push(name)
      const itemId = await catalog.seedItem({ name })
      await seedOrder(
        user.id,
        method,
        [{ itemId, quantity: 1 }],
        OrderStatus.DONE,
      )
    }
    await seedOrder(
      user.id,
      method,
      [{ itemId: cola, quantity: 3 }],
      OrderStatus.DONE,
    )
    await seedOrder(
      user.id,
      method,
      [{ itemId: cola, quantity: 2 }],
      OrderStatus.DONE,
    )
    await seedOrder(
      user.id,
      method,
      [{ itemId: chips, quantity: 4 }],
      OrderStatus.DONE,
    )
    // None of these orders is done.
    await seedOrder(
      user.id,
      method,
      [{ itemId: chips, quantity: 9 }],
      OrderStatus.ORDERED,
    )
    await seedOrder(
      user.id,
      method,
      [{ itemId: chips, quantity: 9 }],
      OrderStatus.CANCELED,
    )

    const recap = await buildRecap(isolated.db)

    expect(recap.orders.count).toBe(9)
    expect(recap.orders.topItems).toEqual([
      { name: 'Cola', amount: 5 },
      { name: 'Chips', amount: 4 },
      { name: 'Extra 0', amount: 1 },
      { name: 'Extra 1', amount: 1 },
      { name: 'Extra 2', amount: 1 },
    ])
  })

  it('stores the orders report as money', async () => {
    const user = await seedUser()
    const cash = await catalog.seedPaymentMethod({ name: 'Cash' })
    const item = await catalog.seedItem({ name: 'Cola', price: 250 })
    await seedOrder(
      user.id,
      cash,
      [{ itemId: item, quantity: 2 }],
      OrderStatus.DONE,
      false,
    )
    await seedOrder(
      user.id,
      cash,
      [{ itemId: item, quantity: 1 }],
      OrderStatus.DONE,
    )
    await balances.seedTransaction(user.id, 2000, BalanceTransactionKind.TOP_UP)
    await balances.seedTransaction(user.id, -500, BalanceTransactionKind.PAYOUT)

    const { money } = await buildRecap(isolated.db)

    const report = await new OrdersRepository(isolated.db).report()
    const balance = await new BalanceRepository(isolated.db).totals()
    expect(money).toEqual({ ...report, balance })
    expect(money.revenue).toEqual([
      {
        paymentMethodId: cash,
        name: 'Cash',
        orders: 2,
        total: 750,
        unpaidTotal: 500,
        discountGiven: 0,
      },
    ])
    expect(money.balance.topUps).toBe(2000)
  })

  it('keeps the price at order time', async () => {
    const user = await seedUser()
    const method = await catalog.seedPaymentMethod({ name: 'Cash' })
    const item = await catalog.seedItem({ name: 'Cola', price: 250 })
    await seedOrder(
      user.id,
      method,
      [{ itemId: item, quantity: 2 }],
      OrderStatus.DONE,
    )

    await isolated.db
      .update(itemsTable)
      .set({ price: 999 })
      .where(eq(itemsTable.id, item))
      .execute()

    expect((await buildRecap(isolated.db)).money.revenue[0].total).toBe(500)
  })

  it('counts the active users and the ones that checked in', async () => {
    await seedUser()
    await seedUser({ checkedInAt: NOW })
    await seedUser({ checkedInAt: NOW })
    // These users have not signed up yet or are not allowed in.
    await seedUser({ status: UserStatus.REGISTERED })
    await seedUser({ status: UserStatus.BLOCKED, checkedInAt: NOW })

    expect((await buildRecap(isolated.db)).attendees).toEqual({
      registered: 3,
      checkedIn: 2,
    })
  })

  it('keeps the names and links of the sponsors in their order and no logo', async () => {
    await sponsors.seedEntry({
      name: 'Second',
      link: null,
      position: 2,
    })
    await sponsors.seedEntry({
      name: 'First',
      link: 'https://first.example',
      position: 1,
    })

    const { sponsors: stored } = await buildRecap(isolated.db)

    expect(stored).toEqual([
      { name: 'First', link: 'https://first.example' },
      { name: 'Second', link: null },
    ])
    for (const sponsor of stored ?? []) {
      expect(sponsor).not.toHaveProperty('logo')
      expect(sponsor).not.toHaveProperty('logoId')
      expect(sponsor).not.toHaveProperty('logoUrl')
    }
  })

  it('keeps the clicks per sponsor by name, 0 included, in the order of the sponsors', async () => {
    const clicks = new SponsorClicksRepository(isolated.db)
    const second = await sponsors.seedEntry({ name: 'Second', position: 2 })
    await sponsors.seedEntry({ name: 'Silent', position: 3 })
    const first = await sponsors.seedEntry({ name: 'First', position: 1 })
    await clicks.count(first.id)
    await clicks.count(second.id)
    await clicks.count(second.id)

    const { sponsorClicks } = await buildRecap(isolated.db)

    expect(sponsorClicks).toEqual([
      { name: 'First', clicks: 1 },
      { name: 'Second', clicks: 2 },
      { name: 'Silent', clicks: 0 },
    ])
  })

  it('stores the averages and counts', async () => {
    await feedback.seedEntry({ ratingFood: 4, ratingOverall: 5 })
    await feedback.seedEntry({ ratingFood: 5, feedback: null })
    await feedback.seedEntry({ ratingOrganisation: 3 })

    const { ratings } = await buildRecap(isolated.db)

    expect(ratings).toEqual({
      food: { average: 4.5, count: 2 },
      network: { average: null, count: 0 },
      organisation: { average: 3, count: 1 },
      overall: { average: 5, count: 1 },
    })
  })

  it('lists the top 10 downloads with a count', async () => {
    // The file and image rows are the shared ones the seed repository points at, so no file row is needed here.
    await isolated.db.execute(sql`SET FOREIGN_KEY_CHECKS = 0`)
    for (let index = 1; index <= 12; index++) {
      await downloads.seedEntry({ name: `Tool ${index}`, fetchCount: index })
    }
    await downloads.seedEntry({ name: 'Unfetched', fetchCount: 0 })
    await downloads.seedEntry({ name: 'Another 12', fetchCount: 12 })
    await isolated.db.execute(sql`SET FOREIGN_KEY_CHECKS = 1`)

    const recap = await buildRecap(isolated.db)

    // A tie goes by name, a download nobody fetched stays out and only ten remain.
    expect(recap.downloads).toHaveLength(10)
    expect(recap.downloads?.slice(0, 3)).toEqual([
      { name: 'Another 12', fetchCount: 12 },
      { name: 'Tool 12', fetchCount: 12 },
      { name: 'Tool 11', fetchCount: 11 },
    ])
    expect(recap.downloads?.at(-1)).toEqual({
      name: 'Tool 4',
      fetchCount: 4,
    })
  })

  it('archives without a deleted sponsor', async () => {
    const clicks = new SponsorClicksRepository(isolated.db)
    const gone = await sponsors.seedEntry({ name: 'Gone', position: 1 })
    const kept = await sponsors.seedEntry({ name: 'Kept', position: 2 })
    await clicks.count(gone.id)
    await clicks.count(kept.id)
    await sponsors.deleteEntry(gone.id)

    const { sponsorClicks } = await buildRecap(isolated.db)

    expect(sponsorClicks).toEqual([{ name: 'Kept', clicks: 1 }])
  })

  it('reads inside a transaction', async () => {
    await seedUser()

    const recap = await isolated.db.transaction(
      async (transaction) => await buildRecap(transaction),
    )

    expect(recap.attendees.registered).toBe(1)
  })
})

import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { count, eq } from 'drizzle-orm'
import type { MySqlTable } from 'drizzle-orm/mysql-core'
import { OrderLineKind } from '@repo/shared/src/api/general/orders/orderTypes'
import { SeatingSide } from '@repo/shared/src/api/general/seating/seatingTypes'
import { AnnouncementTargetKind } from '@repo/shared/src/api/general/announcements/announcementTargets.schema'
import wipeParty from './wipeParty'
import TournamentRemindersRepository from '~/src/db/repository/TournamentReminders'
import sponsorsTable from '~/src/db/schema/independent/sponsors'
import sponsorClicksTable from '~/src/db/schema/sponsorClicks'
import SponsorClicksRepository from '~/src/db/repository/SponsorClicks'
import usersTable from '~/src/db/schema/users'
import gamesTable from '~/src/db/schema/independent/games'
import settingsTable from '~/src/db/schema/independent/settings'
import seatingPlansTable from '~/src/db/schema/seating/seatingPlans'
import seatingSeatsTable from '~/src/db/schema/seating/seatingSeats'
import gameServersTable from '~/src/db/schema/gameServers'
import itemsTable from '~/src/db/schema/orders/items'
import itemTagsTable from '~/src/db/schema/orders/itemTags'
import itemTagAssociationsTable from '~/src/db/schema/orders/itemTagAssociations'
import paymentMethodsTable from '~/src/db/schema/orders/paymentMethods'
import balanceCardsTable from '~/src/db/schema/orders/balanceCards'
import etiPlayersTable from '~/src/db/schema/independent/etiPlayers'
import etiGameSessionsTable from '~/src/db/schema/independent/etiGameSessions'
import etiPlayerLinksTable from '~/src/db/schema/independent/etiPlayerLinks'
import ordersTable from '~/src/db/schema/orders/orders'
import orderItemsTable from '~/src/db/schema/orders/orderItems'
import discountsTable from '~/src/db/schema/orders/discounts'
import discountTargetsTable from '~/src/db/schema/orders/discountTargets'
import DiscountsTestRepository from '~/tests/db/repositories/DiscountsTest'
import { DiscountTargetKind } from '@repo/shared/src/api/admin/orders/discounts.schema'
import balanceTransactionsTable from '~/src/db/schema/orders/balanceTransactions'
import seatingOccupantsTable from '~/src/db/schema/seating/seatingOccupants'
import tournamentsTable from '~/src/db/schema/tournament/tournaments'
import tournamentTeamsTable from '~/src/db/schema/tournament/tournamentTeams'
import tournamentTeamMembersTable from '~/src/db/schema/tournament/tournamentTeamMembers'
import tournamentMatchesTable from '~/src/db/schema/tournament/tournamentMatches'
import tournamentMatchTeamsTable from '~/src/db/schema/tournament/tournamentMatchTeams'
import tournamentRemindersTable from '~/src/db/schema/tournamentReminders'
import announcementsTable from '~/src/db/schema/independent/announcements'
import announcementUsersTable from '~/src/db/schema/announcementUsers'
import scheduledAnnouncementsTable, {
  scheduledAnnouncementTargetsTable,
} from '~/src/db/schema/scheduledAnnouncements'
import ScheduledAnnouncementsTestRepository from '~/tests/db/repositories/ScheduledAnnouncementsTest'
import pollTable from '~/src/db/schema/poll/poll'
import pollItemsTable from '~/src/db/schema/poll/pollItems'
import pollVotesTable from '~/src/db/schema/poll/pollVotes'
import gameSearchTable from '~/src/db/schema/gameSearch'
import gameSearchUsersTable from '~/src/db/schema/gameSearchUsers'
import timetableTable from '~/src/db/schema/independent/timetable'
import timetableRemindersTable from '~/src/db/schema/timetableReminders'
import feedbackTable from '~/src/db/schema/independent/feedback'
import boardPostsTable from '~/src/db/schema/boardPosts'
import dutyShiftsTable from '~/src/db/schema/dutyShifts'
import dutyShiftSeriesTable from '~/src/db/schema/dutyShiftSeries'
import dutyAvailabilitiesTable from '~/src/db/schema/dutyAvailabilities'
import dutyPreferencesTable from '~/src/db/schema/dutyPreferences'
import { HelpDeskCategory } from '@repo/shared/src/api/general/helpDesk/helpDeskFields.schema'
import helpDeskTicketsTable from '~/src/db/schema/helpDeskTickets'
import filesTable from '~/src/db/schema/independent/files'
import restaurantsTable from '~/src/db/schema/restaurants/restaurants'
import restaurantMenuItemsTable from '~/src/db/schema/restaurants/restaurantMenuItems'
import launcherSettingsTable from '~/src/db/schema/independent/launcherSettings'
import serverSecretsTable from '~/src/db/schema/independent/serverSecrets'
import foodRunsTable from '~/src/db/schema/foodRuns/foodRuns'
import foodRunMenuItemsTable from '~/src/db/schema/foodRuns/foodRunMenuItems'
import foodRunParticipantsTable from '~/src/db/schema/foodRuns/foodRunParticipants'
import foodRunLinesTable from '~/src/db/schema/foodRuns/foodRunLines'
import {
  FoodRunPayment,
  FoodRunStatus,
} from '@repo/shared/src/api/general/foodRuns/foodRunTypes'
import gameServerStatusEventsTable from '~/src/db/schema/gameServerStatusEvents'
import chatConversationsTable from '~/src/db/schema/chat/chatConversations'
import chatMembersTable from '~/src/db/schema/chat/chatMembers'
import chatMessagesTable from '~/src/db/schema/chat/chatMessages'
import chatReactionsTable from '~/src/db/schema/chat/chatReactions'
import chatMentionsTable from '~/src/db/schema/chat/chatMentions'
import chatBlocksTable from '~/src/db/schema/chat/chatBlocks'
import gameFollowsTable from '~/src/db/schema/gameFollows'
import { ChatConversationKind } from '@repo/shared/src/api/general/chat/chat.schema'
import UsersTestRepository from '~/tests/db/repositories/UsersTest'
import PermissionGroupsTestRepository from '~/tests/db/repositories/PermissionGroupsTest'
import GamesTestRepository from '~/tests/db/repositories/GamesTest'
import EtiPlayersTestRepository from '~/tests/db/repositories/EtiPlayersTest'
import EtiGameSessionsTestRepository from '~/tests/db/repositories/EtiGameSessionsTest'
import EtiPlayerLinksTestRepository from '~/tests/db/repositories/EtiPlayerLinksTest'
import TournamentTestRepository from '~/tests/db/repositories/TournamentTest'
import TournamentTemplatesTestRepository from '~/tests/db/repositories/TournamentTemplatesTest'
import tournamentTemplatesTable from '~/src/db/schema/tournament/tournamentTemplates'
import helpDeskRepliesTable from '~/src/db/schema/independent/helpDeskReplies'
import HelpDeskRepliesTestRepository from '~/tests/db/repositories/HelpDeskRepliesTest'
import PollTestRepository from '~/tests/db/repositories/PollTest'
import OrderCatalogTestRepository from '~/tests/db/repositories/OrderCatalogTest'
import OrdersTestRepository from '~/tests/db/repositories/OrdersTest'
import BalanceTestRepository from '~/tests/db/repositories/BalanceTest'
import SeatingTestRepository from '~/tests/db/repositories/SeatingTest'
import AnnouncementsTestRepository from '~/tests/db/repositories/AnnouncementsTest'
import GameSearchTestRepository from '~/tests/db/repositories/GameSearchTest'
import TimetableTestRepository from '~/tests/db/repositories/TimetableTest'
import FeedbackTestRepository from '~/tests/db/repositories/FeedbackTest'
import BoardPostsTestRepository from '~/tests/db/repositories/BoardPostsTest'
import DutyShiftsTestRepository from '~/tests/db/repositories/DutyShiftsTest'
import GameServersTestRepository from '~/tests/db/repositories/GameServersTest'
import SettingsTestRepository from '~/tests/db/repositories/SettingsTest'
import SponsorsTestRepository from '~/tests/db/repositories/SponsorsTest'
import ScreenPanelsTestRepository from '~/tests/db/repositories/ScreenPanelsTest'
import screenPanelsTable from '~/src/db/schema/screenPanels'
import WebhooksTestRepository from '~/tests/db/repositories/WebhooksTest'
import WebhookDeliveriesTestRepository from '~/tests/db/repositories/WebhookDeliveriesTest'
import webhooksTable from '~/src/db/schema/webhooks'
import createIsolatedDatabase, {
  ISOLATED_DATABASE_TIMEOUT,
  type IsolatedDatabase,
} from '~/tests/setup/createIsolatedDatabase'

const NOW = new Date('2026-11-21T12:00:00.000Z')
const CARD_UID = '04A1B2C3'

// The tables of the party, each of which the seed fills
const WIPED: Record<string, MySqlTable> = {
  etiGameSessions: etiGameSessionsTable,
  etiPlayers: etiPlayersTable,
  orders: ordersTable,
  orderItems: orderItemsTable,
  discounts: discountsTable,
  discountTargets: discountTargetsTable,
  balanceTransactions: balanceTransactionsTable,
  seatingOccupants: seatingOccupantsTable,
  tournaments: tournamentsTable,
  tournamentTeams: tournamentTeamsTable,
  tournamentTeamMembers: tournamentTeamMembersTable,
  tournamentMatches: tournamentMatchesTable,
  tournamentMatchTeams: tournamentMatchTeamsTable,
  tournamentReminders: tournamentRemindersTable,
  announcements: announcementsTable,
  announcementUsers: announcementUsersTable,
  scheduledAnnouncements: scheduledAnnouncementsTable,
  scheduledAnnouncementTargets: scheduledAnnouncementTargetsTable,
  poll: pollTable,
  pollItems: pollItemsTable,
  pollVotes: pollVotesTable,
  gameSearch: gameSearchTable,
  gameSearchUsers: gameSearchUsersTable,
  timetable: timetableTable,
  timetableReminders: timetableRemindersTable,
  feedback: feedbackTable,
  boardPosts: boardPostsTable,
  dutyShifts: dutyShiftsTable,
  dutyShiftSeries: dutyShiftSeriesTable,
  dutyAvailabilities: dutyAvailabilitiesTable,
  dutyPreferences: dutyPreferencesTable,
  helpDeskTickets: helpDeskTicketsTable,
  sponsorClicks: sponsorClicksTable,
  foodRuns: foodRunsTable,
  foodRunMenuItems: foodRunMenuItemsTable,
  foodRunParticipants: foodRunParticipantsTable,
  foodRunLines: foodRunLinesTable,
  gameServerStatusEvents: gameServerStatusEventsTable,
  chatMessages: chatMessagesTable,
  chatMembers: chatMembersTable,
  chatReactions: chatReactionsTable,
  chatMentions: chatMentionsTable,
  gameFollows: gameFollowsTable,
  screenPanels: screenPanelsTable,
}

// What outlives the party
const KEPT: Record<string, MySqlTable> = {
  users: usersTable,
  games: gamesTable,
  settings: settingsTable,
  seatingPlans: seatingPlansTable,
  seatingSeats: seatingSeatsTable,
  gameServers: gameServersTable,
  items: itemsTable,
  itemTags: itemTagsTable,
  itemTagAssociations: itemTagAssociationsTable,
  paymentMethods: paymentMethodsTable,
  balanceCards: balanceCardsTable,
  etiPlayerLinks: etiPlayerLinksTable,
  restaurants: restaurantsTable,
  restaurantMenuItems: restaurantMenuItemsTable,
  sponsors: sponsorsTable,
  serverSecrets: serverSecretsTable,
  launcherSettings: launcherSettingsTable,
  chatBlocks: chatBlocksTable,
  tournamentTemplates: tournamentTemplatesTable,
  helpDeskReplies: helpDeskRepliesTable,
}

// A database of its own: the wipe empties whole tables, which the specs on the shared one would lose
describe('wipeParty', () => {
  let isolated: IsolatedDatabase
  let userId: number
  let otherUserId: number

  const countRows = async (table: MySqlTable) => {
    const [{ total }] = await isolated.db
      .select({ total: count() })
      .from(table)
      .execute()
    return total
  }

  const countAll = async (tables: Record<string, MySqlTable>) =>
    Object.fromEntries(
      await Promise.all(
        Object.entries(tables).map(
          async ([name, table]) => [name, await countRows(table)] as const,
        ),
      ),
    )

  // A room with a member and a message, a group and a direct message, and a block between two users
  const seedChat = async () => {
    const { db } = isolated
    const [{ insertId: roomId }] = await db
      .insert(chatConversationsTable)
      .values({
        kind: ChatConversationKind.ROOM,
        name: 'general',
        position: 0,
        createdAt: NOW,
      })
      .execute()
    const [{ insertId: groupId }] = await db
      .insert(chatConversationsTable)
      .values({
        kind: ChatConversationKind.GROUP,
        name: 'Squad',
        ownerId: userId,
        createdAt: NOW,
      })
      .execute()
    const [{ insertId: directId }] = await db
      .insert(chatConversationsTable)
      .values({
        kind: ChatConversationKind.DIRECT,
        directKey: `${userId}:${otherUserId}`,
        createdAt: NOW,
      })
      .execute()
    await db
      .insert(chatMembersTable)
      .values([
        { conversationId: roomId, userId, joinedAt: NOW },
        { conversationId: groupId, userId, joinedAt: NOW },
        { conversationId: directId, userId, joinedAt: NOW },
      ])
      .execute()
    const [{ insertId: messageId }] = await db
      .insert(chatMessagesTable)
      .values({
        conversationId: roomId,
        authorId: userId,
        body: 'hello',
        createdAt: NOW,
      })
      .execute()
    await db
      .insert(chatMessagesTable)
      .values({
        conversationId: groupId,
        authorId: userId,
        body: 'hi squad',
        createdAt: NOW,
      })
      .execute()
    await db
      .update(chatConversationsTable)
      .set({ lastMessageId: messageId })
      .where(eq(chatConversationsTable.id, roomId))
      .execute()
    await db
      .insert(chatReactionsTable)
      .values({ messageId, userId, emoji: '👍' })
      .execute()
    await db
      .insert(chatMentionsTable)
      .values({ messageId, userId: otherUserId })
      .execute()
    await db
      .insert(chatBlocksTable)
      .values({ blockerId: userId, blockedId: otherUserId, createdAt: NOW })
      .execute()
    await db
      .insert(dutyAvailabilitiesTable)
      .values({
        userId,
        start: NOW,
        end: new Date('2026-11-21T14:00:00.000Z'),
        note: null,
      })
      .execute()
    await db
      .insert(dutyPreferencesTable)
      .values({ userId, text: 'Bar' })
      .execute()
    const followedGame = await new GamesTestRepository(db).seedEntry()
    await db
      .insert(gameFollowsTable)
      .values({ userId, gameName: followedGame.name, createdAt: NOW })
      .execute()
  }

  // One row or more in every table of the party, linked the way the app links them
  const seedParty = async () => {
    const { db } = isolated
    const player = await new EtiPlayersTestRepository(db).seedEntry()
    await new EtiGameSessionsTestRepository(db).seedEntry({
      playerId: player.id,
    })
    await new EtiPlayerLinksTestRepository(db).seedEntry({
      source: player.source,
      sourceKey: player.sourceKey,
      userId,
    })

    const catalog = new OrderCatalogTestRepository(db)
    const itemId = await catalog.seedItem({ restockAlertedAt: NOW })
    const paymentMethodId = await catalog.seedPaymentMethod()
    await new DiscountsTestRepository(db).seedEntry({
      targets: [{ kind: DiscountTargetKind.ITEM, targetId: itemId }],
    })
    const { id: orderId } = await new OrdersTestRepository(db).place(
      userId,
      {
        paymentMethodId,
        note: '',
        lines: [{ kind: OrderLineKind.ITEM, id: itemId, quantity: 1 }],
      },
      NOW,
    )
    const balances = new BalanceTestRepository(db)
    await balances.linkCard(userId, CARD_UID, NOW)
    await balances.seedTransaction(userId, 500)

    const seating = new SeatingTestRepository(db)
    const plan = await seating.seedPlan({ isActive: true })
    const { seatIds } = await seating.seedTable(plan.id, {
      seats: [{ side: SeatingSide.TOP, position: 0, label: 'A1' }],
    })
    await seating.seatUser(seatIds[0], userId)

    const tournaments = new TournamentTestRepository(db)
    const tournament = await tournaments.seedEntry()
    const team = await tournaments.seedTeam(tournament.id, {}, [{ userId }])
    await tournaments.seedMatch(tournament.id, {}, [{ teamId: team.id }])
    await new TournamentRemindersRepository(db).set(tournament.id, userId)

    await new TournamentTemplatesTestRepository(db).seedEntry()

    const sponsor = await new SponsorsTestRepository(db).seedEntry()
    await new SponsorClicksRepository(db).count(sponsor.id)

    const announcement = await new AnnouncementsTestRepository(db).seedEntry()
    await db
      .insert(announcementUsersTable)
      .values({ announcementId: announcement.id, userId })
      .execute()

    await new ScheduledAnnouncementsTestRepository(db).create(
      {
        message: 'pending',
        sendAt: NOW,
        createdAt: NOW,
        createdBy: userId,
      },
      [{ kind: AnnouncementTargetKind.USER, id: userId }],
    )

    const poll = await new PollTestRepository(db).seedEntry()
    await db
      .insert(pollVotesTable)
      .values({ pollId: poll.id, itemId: poll.items[0].id, userId })
      .execute()

    const game = await new GamesTestRepository(db).seedEntry()
    await new GameSearchTestRepository(db).seedSearch(
      userId,
      { gameName: game.name },
      [otherUserId],
    )
    const entry = await new TimetableTestRepository(db).seedEntry()
    await db
      .insert(timetableRemindersTable)
      .values({ timetableId: entry.id, userId })
      .execute()
    await new FeedbackTestRepository(db).seedEntry()
    await new BoardPostsTestRepository(db).seedEntry(userId)
    const series = await db
      .insert(dutyShiftSeriesTable)
      .values({
        title: 'someSeries',
        firstStart: NOW,
        lastStart: NOW,
        durationMinutes: 60,
        intervalMinutes: 60,
      })
      .execute()
    await new DutyShiftsTestRepository(db).seedEntry({
      userId,
      seriesId: series[0].insertId,
    })
    await db
      .insert(helpDeskTicketsTable)
      .values({
        userId,
        category: HelpDeskCategory.OTHER,
        text: 'need a cable',
        seatLabel: 'A1',
        createdAt: NOW,
        queuedAt: NOW,
      })
      .execute()
    // The push keys outlive a party, or every browser would have to subscribe anew
    await db
      .insert(serverSecretsTable)
      .values({ name: 'vapidKeys', value: '{}' })
      .execute()
    // A restaurant belongs to no party, so the run that came from it is wiped and the restaurant stays
    const [{ insertId: restaurantId }] = await db
      .insert(restaurantsTable)
      .values({ name: 'Pizza Roma', phone: '0123', updatedAt: NOW })
      .execute()
    await db
      .insert(restaurantMenuItemsTable)
      .values({ restaurantId, name: 'Salami', price: 900 })
      .execute()
    const [{ insertId: foodRunId }] = await db
      .insert(foodRunsTable)
      .values({
        title: 'Pizza',
        restaurantId,
        description: '',
        hostUserId: userId,
        deadline: NOW,
        status: FoodRunStatus.OPEN,
        createdAt: NOW,
      })
      .execute()
    const [{ insertId: menuItemId }] = await db
      .insert(foodRunMenuItemsTable)
      .values({ foodRunId, name: 'Salami', price: 900 })
      .execute()
    await db
      .insert(foodRunParticipantsTable)
      .values({ foodRunId, userId, payment: FoodRunPayment.CASH })
      .execute()
    await db
      .insert(foodRunLinesTable)
      .values({ foodRunId, userId, menuItemId, quantity: 1 })
      .execute()
    const server = await new GameServersTestRepository(db).seedEntry()
    await db
      .insert(gameServerStatusEventsTable)
      .values({ gameServerId: server.id, online: true, at: NOW })
      .execute()

    await seedChat()
    await new ScreenPanelsTestRepository(db).seedEntry()

    await new SettingsTestRepository(db).seedEntry({
      name: 'name',
      value: 'LanLoft',
    })
    await db
      .update(usersTable)
      .set({
        paidAt: NOW,
        checkedInAt: NOW,
        doNotDisturbUntil: new Date('2999-01-01T00:00:00Z'),
      })
      .where(eq(usersTable.id, userId))
      .execute()

    return { orderId }
  }

  beforeAll(async () => {
    isolated = await createIsolatedDatabase()
    const permissionGroupId = (
      await new PermissionGroupsTestRepository(isolated.db).seedEntry()
    ).id
    const users = new UsersTestRepository(isolated.db)
    userId = (await users.seedEntry({ permissionGroupId })).id
    otherUserId = (await users.seedEntry({ permissionGroupId })).id
    await seedParty()
  }, ISOLATED_DATABASE_TIMEOUT)

  afterAll(async () => {
    await isolated.stop()
  })

  it('wipes the party tables, deletes the chat messages, groups and direct messages but keeps the rooms emptied, and keeps users, games, seating plans and settings', async () => {
    const seeded = await countAll(WIPED)
    expect(Object.entries(seeded).filter(([, total]) => total === 0)).toEqual(
      [],
    )
    const kept = await countAll(KEPT)
    expect(kept.restaurants).toBe(1)
    expect(kept.restaurantMenuItems).toBe(1)
    expect(kept.serverSecrets).toBeGreaterThanOrEqual(1)

    await isolated.db.transaction(async (tx) => {
      await wipeParty(tx)
    })

    expect(await countAll(WIPED)).toEqual(
      Object.fromEntries(Object.keys(WIPED).map((name) => [name, 0])),
    )
    expect(await countAll(KEPT)).toEqual(kept)
    // The room stays without its messages, the groups and direct messages go; a block is no party data
    const conversations = await isolated.db
      .select({
        kind: chatConversationsTable.kind,
        lastMessageId: chatConversationsTable.lastMessageId,
      })
      .from(chatConversationsTable)
      .execute()
    expect(conversations).toEqual([
      { kind: ChatConversationKind.ROOM, lastMessageId: null },
    ])
    const users = await isolated.db
      .select({
        paidAt: usersTable.paidAt,
        checkedInAt: usersTable.checkedInAt,
        doNotDisturbUntil: usersTable.doNotDisturbUntil,
      })
      .from(usersTable)
      .execute()
    expect(users).toEqual([
      { paidAt: null, checkedInAt: null, doNotDisturbUntil: null },
      { paidAt: null, checkedInAt: null, doNotDisturbUntil: null },
    ])
  })

  it('empties the tournament reminders', async () => {
    expect(await countRows(tournamentRemindersTable)).toBe(0)
  })

  it('deletes the series', async () => {
    expect(await countRows(dutyShiftSeriesTable)).toBe(0)
  })

  it('deletes the discounts', async () => {
    expect(await countRows(discountsTable)).toBe(0)
    expect(await countRows(discountTargetsTable)).toBe(0)
  })

  it('deletes the availabilities and preferences', async () => {
    expect(await countRows(dutyAvailabilitiesTable)).toBe(0)
    expect(await countRows(dutyPreferencesTable)).toBe(0)
  })

  // The templates are what the admins carry over from one party to the next, though the wipe deletes every tournament
  it('keeps the templates on a wipe', async () => {
    const templates = new TournamentTemplatesTestRepository(isolated.db)
    const template = await templates.seedEntry({ name: 'Kept template' })
    const before = await templates.findAll()
    expect(before.map(({ id }) => id)).toContain(template.id)

    await isolated.db.transaction(async (tx) => {
      await wipeParty(tx)
    })

    expect(await templates.findAll()).toEqual(before)
  })

  // The saved answers are the orga's own wording, which the next party starts with
  it('keeps the replies through the wipe', async () => {
    const replies = new HelpDeskRepliesTestRepository(isolated.db)
    const reply = await replies.seedEntry({ title: 'Kept reply' })
    const before = await replies.findByLanguage('de')
    expect(before.map(({ id }) => id)).toContain(reply.id)

    await isolated.db.transaction(async (tx) => {
      await wipeParty(tx)
    })

    expect(await replies.findByLanguage('de')).toEqual(before)
  })

  it('empties the clicks and keeps the sponsors', async () => {
    const clicks = new SponsorClicksRepository(isolated.db)
    const sponsors = new SponsorsTestRepository(isolated.db)
    const sponsor = await sponsors.seedEntry({ name: 'Clicked' })
    await clicks.count(sponsor.id)
    expect(await clicks.list()).toEqual([{ sponsorId: sponsor.id, count: 1 }])
    const sponsorsBefore = await countRows(sponsorsTable)

    await isolated.db.transaction(async (tx) => {
      await wipeParty(tx)
    })

    expect(await clicks.list()).toEqual([])
    expect(await countRows(sponsorsTable)).toBe(sponsorsBefore)
  })

  // The admins set the webhooks up once, while the messages waiting for them belong to the party
  it('deletes the deliveries and keeps the webhooks', async () => {
    const webhooks = new WebhooksTestRepository(isolated.db)
    const deliveries = new WebhookDeliveriesTestRepository(isolated.db)
    const webhook = await webhooks.seedEntry({ name: 'Kept webhook' })
    await deliveries.seedEntry({ webhookId: webhook.id })
    await deliveries.seedEntry({ webhookId: webhook.id, attempts: 4 })
    const webhooksBefore = await countRows(webhooksTable)

    await isolated.db.transaction(async (tx) => {
      await wipeParty(tx)
    })

    expect(await deliveries.findAll()).toEqual([])
    expect(await countRows(webhooksTable)).toBe(webhooksBefore)
    expect(await webhooks.findRow(webhook.id)).toMatchObject({
      name: 'Kept webhook',
    })
  })

  // the link names the machine by its source and key, so it finds the player again once it reports at the next party
  it('should keep the player links', async () => {
    const links = new EtiPlayerLinksTestRepository(isolated.db)
    const before = await links.findAllOfUser(userId)
    expect(before).toHaveLength(1)

    await isolated.db.transaction(async (tx) => {
      await wipeParty(tx)
    })

    expect(await links.findAllOfUser(userId)).toEqual(before)
  })

  // the next party's first shortage alerts again
  it('should unflag the items that alerted a restock', async () => {
    await isolated.db.transaction(async (tx) => {
      await wipeParty(tx)
    })

    const items = await isolated.db
      .select({ restockAlertedAt: itemsTable.restockAlertedAt })
      .from(itemsTable)
      .execute()
    expect(items.length).toBeGreaterThan(0)
    expect(items.every((row) => row.restockAlertedAt === null)).toBe(true)
  })

  it('removes the pictures', async () => {
    const { db } = isolated
    const [{ insertId: fileId }] = await db
      .insert(filesTable)
      .values({
        name: 'wipe-party-picture.png',
        filePath: '/.private/help-desk/picture.png',
      })
      .execute()
    // the party was wiped by the tests before, so the ticket is seeded here
    await db
      .insert(helpDeskTicketsTable)
      .values({
        userId,
        category: HelpDeskCategory.OTHER,
        text: 'a photo of the cable',
        seatLabel: null,
        imageFileId: fileId,
        createdAt: NOW,
        queuedAt: NOW,
      })
      .execute()

    const paths = await isolated.db.transaction(
      async (tx) => await wipeParty(tx),
    )

    expect(paths).toEqual(['/.private/help-desk/picture.png'])
    expect(
      await db.select().from(filesTable).where(eq(filesTable.id, fileId)),
    ).toEqual([])
  })

  it('deletes the panels and their images on wipe', async () => {
    const { db } = isolated
    const [{ insertId: fileId }] = await db
      .insert(filesTable)
      .values({ name: 'hall.png', filePath: '/files/hall.png' })
      .execute()
    await new ScreenPanelsTestRepository(db).seedEntry({ imageFileId: fileId })

    const paths = await isolated.db.transaction(
      async (tx) => await wipeParty(tx),
    )

    expect(paths).toEqual(['/files/hall.png'])
    expect(await db.select().from(screenPanelsTable)).toEqual([])
    expect(
      await db.select().from(filesTable).where(eq(filesTable.id, fileId)),
    ).toEqual([])
  })

  it('drops the custom entries from the setting', async () => {
    const { db } = isolated
    const panel = await new ScreenPanelsTestRepository(db).seedEntry()
    const settings = new SettingsTestRepository(db)
    await settings.deleteEntry('screenPanels')
    await settings.seedEntry({
      name: 'screenPanels',
      value: `nowNext,custom:${panel.id},tournaments`,
    })

    await isolated.db.transaction(async (tx) => {
      await wipeParty(tx)
    })

    expect(await settings.findValue('screenPanels')).toBe('nowNext,tournaments')
  })

  it('removes a forgotten-password ticket without a user', async () => {
    const { db } = isolated
    await db
      .insert(helpDeskTicketsTable)
      .values({
        userId: null,
        claimedName: 'Forgetful',
        category: HelpDeskCategory.PASSWORD,
        text: 'At the corner table',
        seatLabel: null,
        createdAt: NOW,
        queuedAt: NOW,
      })
      .execute()

    await isolated.db.transaction(async (tx) => {
      await wipeParty(tx)
    })

    expect(await db.select().from(helpDeskTicketsTable)).toEqual([])
  })

  it('resets balance cards to 0', async () => {
    const balances = new BalanceTestRepository(isolated.db)
    await balances.seedTransaction(userId, 700)
    await balances.seedTransaction(otherUserId, 300)

    await isolated.db.transaction(async (tx) => {
      await wipeParty(tx)
    })

    // The card stays linked, its balance is the sum of the transactions the wipe deleted
    expect(await balances.findUserIdByCard(CARD_UID)).toBe(userId)
    expect(await balances.balanceOf(userId)).toBe(0)
    expect(await balances.balanceOf(otherUserId)).toBe(0)
    expect(await balances.totals()).toEqual({
      topUps: 0,
      payouts: 0,
      spent: 0,
      outstanding: 0,
      debt: 0,
    })
  })
})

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
import {
  BalanceTransactionKind,
  OrderStatus,
} from '@repo/shared/src/api/general/orders/orderTypes'
import TournamentTestRepository from '~/tests/db/repositories/TournamentTest'
import TournamentRemindersRepository from '~/src/db/repository/TournamentReminders'
import FeedbackTestRepository from '~/tests/db/repositories/FeedbackTest'
import ChatConversationsTestRepository from '~/tests/db/repositories/ChatConversationsTest'
import ChatMessagesTestRepository from '~/tests/db/repositories/ChatMessagesTest'
import AnnouncementsTestRepository from '~/tests/db/repositories/AnnouncementsTest'
import chatBlocksTable from '~/src/db/schema/chat/chatBlocks'
import dutyAvailabilitiesTable from '~/src/db/schema/dutyAvailabilities'
import dutyPreferencesTable from '~/src/db/schema/dutyPreferences'
import pushSubscriptionsTable from '~/src/db/schema/pushSubscriptions'
import announcementUsersTable from '~/src/db/schema/announcementUsers'
import announcementsTable from '~/src/db/schema/independent/announcements'
import { ChatConversationKind } from '@repo/shared/src/api/general/chat/chat.schema'
import { inArray } from 'drizzle-orm'
import { BoardPostKind } from '@repo/shared/src/api/general/board/boardFields.schema'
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
        status: OrderStatus.DONE,
        note: label,
        createdAt: now,
        statusChangedAt: now,
        handedOutAt: now,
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
      handedOutAt: '2026-11-20T10:00:00.000Z',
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

  it('should export the feedback, chat, borrowed things, duty wishes, push devices and targeted announcements of the user, without keys, address or the blocks of others', async () => {
    const { db } = drizzleSetup
    const feedbackRepository = new FeedbackTestRepository(db)
    const conversations = new ChatConversationsTestRepository(db)
    const messages = new ChatMessagesTestRepository(db)
    const announcements = new AnnouncementsTestRepository(db)
    const user = await users.seedEntry({ permissionGroupId })
    const other = await users.seedEntry({ permissionGroupId })
    const now = new Date('2026-11-20T10:00:00.000Z')
    const conversation = await conversations.seedEntry({
      kind: ChatConversationKind.GROUP,
      name: 'export-spec group',
      ownerId: user.id,
    })
    const feedbackIds: number[] = []
    const announcementIds: number[] = []
    const postIds: number[] = []
    // the feedback, push and announcement specs count their rows, so this spec removes its own at once
    try {
      for (const [userId, label] of [
        [user.id, 'own'],
        [other.id, 'foreign'],
      ] as const) {
        const entry = await feedbackRepository.seedEntry({
          userId,
          ip: '10.9.8.7',
          username: `export-spec ${label}`,
          feedback: `${label} feedback`,
          createdAt: now,
        })
        feedbackIds.push(entry.id)
        await conversations.seedMember(conversation.id, userId, {
          joinedAt: now,
        })
        const message = await messages.seedEntry({
          conversationId: conversation.id,
          authorId: userId,
          body: `${label} message`,
          createdAt: now,
        })
        await messages.seedReaction(
          message.id,
          userId,
          label === 'own' ? '👍' : '🎉',
        )
        await db.insert(dutyAvailabilitiesTable).values({
          userId,
          start: now,
          end: new Date('2026-11-20T14:00:00.000Z'),
          note: `${label} note`,
        })
        await db
          .insert(dutyPreferencesTable)
          .values({ userId, text: `${label} prefers the bar` })
        await db.insert(pushSubscriptionsTable).values({
          userId,
          endpoint: `https://fcm.googleapis.com/fcm/send/export-spec-${label}-${userId}`,
          p256dh: `${label}-p256dh-key`,
          auth: `${label}-auth-key`,
          createdAt: now,
        })
        const announcement = await announcements.seedEntry({
          message: `${label} announcement`,
          createdAt: now,
          isTargeted: true,
        })
        announcementIds.push(announcement.id)
        await db
          .insert(announcementUsersTable)
          .values({ announcementId: announcement.id, userId, isSilent: true })
      }
      // a lend post of the other user that the user borrowed, and one the other borrowed from the user
      const borrowed = await posts.seedEntry(other.id, {
        kind: BoardPostKind.LEND,
        title: 'export-spec borrowed drill',
        borrowerUserId: user.id,
        lentAt: now,
      })
      const lent = await posts.seedEntry(user.id, {
        kind: BoardPostKind.LEND,
        title: 'export-spec lent cable',
        borrowerUserId: other.id,
        lentAt: now,
      })
      postIds.push(borrowed.id, lent.id)
      await db.insert(chatBlocksTable).values([
        { blockerId: user.id, blockedId: other.id, createdAt: now },
        { blockerId: other.id, blockedId: user.id, createdAt: now },
      ])

      const result = await exportUserData(db, user.id)

      expect(result!.feedback).toEqual([
        expect.objectContaining({
          id: feedbackIds[0],
          username: 'export-spec own',
          feedback: 'own feedback',
          createdAt: '2026-11-20T10:00:00.000Z',
          handledAt: null,
        }),
      ])
      expect(result!.chatMessages).toEqual([
        expect.objectContaining({
          conversationId: conversation.id,
          conversationKind: ChatConversationKind.GROUP,
          conversationName: 'export-spec group',
          body: 'own message',
          createdAt: '2026-11-20T10:00:00.000Z',
          editedAt: null,
          deletedAt: null,
        }),
      ])
      expect(result!.chatMemberships).toEqual([
        {
          conversationId: conversation.id,
          conversationKind: ChatConversationKind.GROUP,
          conversationName: 'export-spec group',
          isOwner: true,
          joinedAt: '2026-11-20T10:00:00.000Z',
        },
      ])
      expect(result!.borrowedBoardPosts).toEqual([
        {
          id: borrowed.id,
          title: 'export-spec borrowed drill',
          lentAt: '2026-11-20T10:00:00.000Z',
          resolvedAt: null,
        },
      ])
      expect(result!.chatReactions).toEqual([
        { messageId: result!.chatMessages[0].id, emoji: '👍' },
      ])
      expect(result!.chatBlocks).toEqual([
        {
          blockedUserId: other.id,
          blockedUsername: other.username,
          createdAt: '2026-11-20T10:00:00.000Z',
        },
      ])
      expect(result!.dutyAvailabilities).toEqual([
        {
          start: '2026-11-20T10:00:00.000Z',
          end: '2026-11-20T14:00:00.000Z',
          note: 'own note',
        },
      ])
      expect(result!.dutyPreference).toBe('own prefers the bar')
      expect(result!.pushSubscriptions).toEqual([
        {
          endpoint: `https://fcm.googleapis.com/fcm/send/export-spec-own-${user.id}`,
          createdAt: '2026-11-20T10:00:00.000Z',
        },
      ])
      expect(result!.targetedAnnouncements).toEqual([
        {
          announcementId: announcementIds[0],
          message: 'own announcement',
          createdAt: '2026-11-20T10:00:00.000Z',
          isSilent: true,
        },
      ])
      const exported = JSON.stringify(result)
      expect(exported).not.toContain('foreign')
      expect(exported).not.toContain('10.9.8.7')
      expect(exported).not.toContain('p256dh-key')
      expect(exported).not.toContain('auth-key')
    } finally {
      await db
        .delete(pushSubscriptionsTable)
        .where(inArray(pushSubscriptionsTable.userId, [user.id, other.id]))
      for (const id of feedbackIds) {
        await feedbackRepository.deleteEntry(id)
      }
      if (announcementIds.length) {
        await db
          .delete(announcementsTable)
          .where(inArray(announcementsTable.id, announcementIds))
      }
      await posts.deleteEntries(postIds)
      await conversations.deleteEntries([conversation.id])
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
      borrowedBoardPosts: [],
      feedback: [],
      chatMessages: [],
      chatMemberships: [],
      chatReactions: [],
      chatBlocks: [],
      dutyAvailabilities: [],
      dutyPreference: null,
      pushSubscriptions: [],
      targetedAnnouncements: [],
      auditEntries: [],
    })
    expect(new Date(result!.exportedAt).getTime()).not.toBeNaN()
  })

  it('should answer null for a user that does not exist', async () => {
    expect(await exportUserData(drizzleSetup.db, 2_000_000_000)).toBeNull()
  })
})

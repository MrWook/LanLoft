import { and, asc, eq, inArray } from 'drizzle-orm'
import type { MySql2Database } from 'drizzle-orm/mysql2'
import type { ExportProfilePayloadSchema } from '@repo/shared/src/api/profile/exportProfile.schema'
import usersTable from '../../db/schema/users'
import ordersTable from '../../db/schema/orders/orders'
import orderItemsTable from '../../db/schema/orders/orderItems'
import paymentMethodsTable from '../../db/schema/orders/paymentMethods'
import balanceTransactionsTable from '../../db/schema/orders/balanceTransactions'
import foodRunParticipantsTable from '../../db/schema/foodRuns/foodRunParticipants'
import foodRunsTable from '../../db/schema/foodRuns/foodRuns'
import foodRunLinesTable from '../../db/schema/foodRuns/foodRunLines'
import foodRunMenuItemsTable from '../../db/schema/foodRuns/foodRunMenuItems'
import tournamentTeamMembersTable from '../../db/schema/tournament/tournamentTeamMembers'
import tournamentTeamsTable from '../../db/schema/tournament/tournamentTeams'
import tournamentsTable from '../../db/schema/tournament/tournaments'
import pollVotesTable from '../../db/schema/poll/pollVotes'
import pollItemsTable from '../../db/schema/poll/pollItems'
import pollTable from '../../db/schema/poll/poll'
import boardPostsTable from '../../db/schema/boardPosts'
import helpDeskTicketsTable from '../../db/schema/helpDeskTickets'
import gameSearchTable from '../../db/schema/gameSearch'
import gameSearchUsersTable from '../../db/schema/gameSearchUsers'
import seatingOccupantsTable from '../../db/schema/seating/seatingOccupants'
import seatingSeatsTable from '../../db/schema/seating/seatingSeats'
import seatingElementsTable from '../../db/schema/seating/seatingElements'
import seatingPlansTable from '../../db/schema/seating/seatingPlans'
import timetableRemindersTable from '../../db/schema/timetableReminders'
import timetableTable from '../../db/schema/independent/timetable'
import tournamentRemindersTable from '../../db/schema/tournamentReminders'
import auditLogTable from '../../db/schema/auditLog'
import dutyShiftsTable from '../../db/schema/dutyShifts'
import balanceCardsTable from '../../db/schema/orders/balanceCards'
import etiPlayerLinksTable from '../../db/schema/independent/etiPlayerLinks'
import notificationMutesTable from '../../db/schema/notificationMutes'
import gameFollowsTable from '../../db/schema/gameFollows'
import HomeLayoutsRepository from '../../db/repository/HomeLayouts'
import feedbackTable from '../../db/schema/independent/feedback'
import chatMessagesTable from '../../db/schema/chat/chatMessages'
import chatConversationsTable from '../../db/schema/chat/chatConversations'
import chatMembersTable from '../../db/schema/chat/chatMembers'
import chatReactionsTable from '../../db/schema/chat/chatReactions'
import chatBlocksTable from '../../db/schema/chat/chatBlocks'
import dutyAvailabilitiesTable from '../../db/schema/dutyAvailabilities'
import dutyPreferencesTable from '../../db/schema/dutyPreferences'
import pushSubscriptionsTable from '../../db/schema/pushSubscriptions'
import announcementUsersTable from '../../db/schema/announcementUsers'
import announcementsTable from '../../db/schema/independent/announcements'

const toIso = (date: Date) => date.toISOString()
const toNullableIso = (date: Date | null) => (date ? toIso(date) : null)

// Everything the app keeps about one user, for the download of the profile page. Rows of other users are left out
// even where they share a table (the lines of a run belong to the participant), and so are the password hash, the
// staff audit rows (what the user did to others), the keys of the push subscriptions, the address a feedback came
// from, who blocked the user (that is the blocker's to know) and the mentions of the user (they sit in the messages of
// others). What the user did as staff (claimed tickets, bookings, pins) is staff work, not data about them. The
// feedback is the one sent while logged in, found by its user id, as the name in the form anyone may type. Returns
// null for a user that doesn't exist.
const exportUserData = async (
  db: MySql2Database,
  userId: number,
): Promise<ExportProfilePayloadSchema | null> => {
  const users = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.id, userId))
    .execute()
  const user = users.at(0)
  if (!user) {
    return null
  }
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { password, passwordChangedAt, ...profile } = user

  const orders = await db
    .select({
      id: ordersTable.id,
      status: ordersTable.status,
      isPaid: ordersTable.isPaid,
      note: ordersTable.note,
      paymentMethod: paymentMethodsTable.name,
      createdAt: ordersTable.createdAt,
      statusChangedAt: ordersTable.statusChangedAt,
      handedOutAt: ordersTable.handedOutAt,
    })
    .from(ordersTable)
    .innerJoin(
      paymentMethodsTable,
      eq(paymentMethodsTable.id, ordersTable.paymentMethodId),
    )
    .where(eq(ordersTable.userId, userId))
    .orderBy(asc(ordersTable.id))
    .execute()
  const orderIds = orders.map((order) => order.id)
  const orderItems = await (orderIds.length
    ? db
        .select()
        .from(orderItemsTable)
        .where(inArray(orderItemsTable.orderId, orderIds))
        .orderBy(asc(orderItemsTable.id))
        .execute()
    : [])

  const balanceTransactions = await db
    .select()
    .from(balanceTransactionsTable)
    .where(eq(balanceTransactionsTable.userId, userId))
    .orderBy(asc(balanceTransactionsTable.id))
    .execute()

  const participations = await db
    .select({
      foodRunId: foodRunParticipantsTable.foodRunId,
      foodRunTitle: foodRunsTable.title,
      payment: foodRunParticipantsTable.payment,
      paidAt: foodRunParticipantsTable.paidAt,
      chargedAmount: foodRunParticipantsTable.chargedAmount,
    })
    .from(foodRunParticipantsTable)
    .innerJoin(
      foodRunsTable,
      eq(foodRunsTable.id, foodRunParticipantsTable.foodRunId),
    )
    .where(eq(foodRunParticipantsTable.userId, userId))
    .orderBy(asc(foodRunParticipantsTable.foodRunId))
    .execute()
  const foodRunLines = await db
    .select({
      foodRunId: foodRunLinesTable.foodRunId,
      name: foodRunMenuItemsTable.name,
      price: foodRunMenuItemsTable.price,
      quantity: foodRunLinesTable.quantity,
      note: foodRunLinesTable.note,
    })
    .from(foodRunLinesTable)
    .innerJoin(
      foodRunMenuItemsTable,
      eq(foodRunMenuItemsTable.id, foodRunLinesTable.menuItemId),
    )
    .where(eq(foodRunLinesTable.userId, userId))
    .orderBy(asc(foodRunLinesTable.id))
    .execute()

  const tournamentTeams = await db
    .select({
      tournamentId: tournamentsTable.id,
      tournamentName: tournamentsTable.name,
      teamId: tournamentTeamsTable.id,
      teamName: tournamentTeamsTable.name,
      isCaptain: tournamentTeamMembersTable.isCaptain,
      joinedAt: tournamentTeamMembersTable.joinedAt,
    })
    .from(tournamentTeamMembersTable)
    .innerJoin(
      tournamentTeamsTable,
      eq(tournamentTeamsTable.id, tournamentTeamMembersTable.teamId),
    )
    .innerJoin(
      tournamentsTable,
      eq(tournamentsTable.id, tournamentTeamMembersTable.tournamentId),
    )
    .where(eq(tournamentTeamMembersTable.userId, userId))
    .orderBy(asc(tournamentTeamMembersTable.id))
    .execute()

  const pollVotes = await db
    .select({
      pollId: pollTable.id,
      pollTitle: pollTable.title,
      itemId: pollItemsTable.id,
      itemName: pollItemsTable.name,
    })
    .from(pollVotesTable)
    .innerJoin(pollItemsTable, eq(pollItemsTable.id, pollVotesTable.itemId))
    .innerJoin(pollTable, eq(pollTable.id, pollVotesTable.pollId))
    .where(eq(pollVotesTable.userId, userId))
    .orderBy(asc(pollVotesTable.id))
    .execute()

  const boardPosts = await db
    .select({
      id: boardPostsTable.id,
      kind: boardPostsTable.kind,
      title: boardPostsTable.title,
      body: boardPostsTable.body,
      resolvedAt: boardPostsTable.resolvedAt,
      lentAt: boardPostsTable.lentAt,
      createdAt: boardPostsTable.createdAt,
    })
    .from(boardPostsTable)
    .where(eq(boardPostsTable.userId, userId))
    .orderBy(asc(boardPostsTable.id))
    .execute()

  // A lend post belongs to its author, the user only borrowed the thing
  const borrowedBoardPosts = await db
    .select({
      id: boardPostsTable.id,
      title: boardPostsTable.title,
      lentAt: boardPostsTable.lentAt,
      resolvedAt: boardPostsTable.resolvedAt,
    })
    .from(boardPostsTable)
    .where(eq(boardPostsTable.borrowerUserId, userId))
    .orderBy(asc(boardPostsTable.id))
    .execute()

  const helpDeskTickets = await db
    .select({
      id: helpDeskTicketsTable.id,
      category: helpDeskTicketsTable.category,
      text: helpDeskTicketsTable.text,
      seatLabel: helpDeskTicketsTable.seatLabel,
      createdAt: helpDeskTicketsTable.createdAt,
      claimedAt: helpDeskTicketsTable.claimedAt,
      closedAt: helpDeskTicketsTable.closedAt,
      answer: helpDeskTicketsTable.answer,
    })
    .from(helpDeskTicketsTable)
    .where(eq(helpDeskTicketsTable.userId, userId))
    .orderBy(asc(helpDeskTicketsTable.id))
    .execute()

  const gameSearches = await db
    .select({
      id: gameSearchTable.id,
      gameName: gameSearchTable.gameName,
      note: gameSearchTable.note,
      maxPlayers: gameSearchTable.maxPlayers,
      status: gameSearchTable.status,
      creatorUserId: gameSearchTable.creatorUserId,
      joinedAt: gameSearchUsersTable.joinedAt,
    })
    .from(gameSearchUsersTable)
    .innerJoin(
      gameSearchTable,
      eq(gameSearchTable.id, gameSearchUsersTable.gameSearchId),
    )
    .where(eq(gameSearchUsersTable.userId, userId))
    .orderBy(asc(gameSearchTable.id))
    .execute()

  const seats = await db
    .select({
      planName: seatingPlansTable.name,
      label: seatingSeatsTable.label,
    })
    .from(seatingOccupantsTable)
    .innerJoin(
      seatingSeatsTable,
      eq(seatingSeatsTable.id, seatingOccupantsTable.seatId),
    )
    .innerJoin(
      seatingElementsTable,
      eq(seatingElementsTable.id, seatingSeatsTable.elementId),
    )
    .innerJoin(
      seatingPlansTable,
      eq(seatingPlansTable.id, seatingElementsTable.planId),
    )
    .where(eq(seatingOccupantsTable.userId, userId))
    .execute()
  const seat = seats.at(0)

  const timetableReminders = await db
    .select({
      timetableId: timetableTable.id,
      title: timetableTable.title,
      startsAt: timetableTable.start,
    })
    .from(timetableRemindersTable)
    .innerJoin(
      timetableTable,
      eq(timetableTable.id, timetableRemindersTable.timetableId),
    )
    .where(eq(timetableRemindersTable.userId, userId))
    .orderBy(asc(timetableTable.start))
    .execute()

  // Only the reminders the user set: an implicit row was written for a team member who set none, to remember the start
  // the reminder went out for.
  const tournamentReminders = await db
    .select({
      tournamentId: tournamentsTable.id,
      name: tournamentsTable.name,
      sentForStart: tournamentRemindersTable.sentForStart,
    })
    .from(tournamentRemindersTable)
    .innerJoin(
      tournamentsTable,
      eq(tournamentsTable.id, tournamentRemindersTable.tournamentId),
    )
    .where(
      and(
        eq(tournamentRemindersTable.userId, userId),
        eq(tournamentRemindersTable.isImplicit, false),
      ),
    )
    .orderBy(asc(tournamentsTable.startsAt), asc(tournamentsTable.id))
    .execute()

  const auditEntries = await db
    .select()
    .from(auditLogTable)
    .where(
      and(
        eq(auditLogTable.userId, userId),
        eq(auditLogTable.scope, 'attendee'),
      ),
    )
    .orderBy(asc(auditLogTable.id))
    .execute()

  const dutyShifts = await db
    .select({
      id: dutyShiftsTable.id,
      title: dutyShiftsTable.title,
      start: dutyShiftsTable.start,
      end: dutyShiftsTable.end,
      note: dutyShiftsTable.note,
      offeredAt: dutyShiftsTable.offeredAt,
    })
    .from(dutyShiftsTable)
    .where(eq(dutyShiftsTable.userId, userId))
    .orderBy(asc(dutyShiftsTable.start), asc(dutyShiftsTable.id))
    .execute()

  const hostedFoodRuns = await db
    .select({
      id: foodRunsTable.id,
      title: foodRunsTable.title,
      description: foodRunsTable.description,
      status: foodRunsTable.status,
      deadline: foodRunsTable.deadline,
      createdAt: foodRunsTable.createdAt,
      orderedAt: foodRunsTable.orderedAt,
      deliveredAt: foodRunsTable.deliveredAt,
    })
    .from(foodRunsTable)
    .where(eq(foodRunsTable.hostUserId, userId))
    .orderBy(asc(foodRunsTable.id))
    .execute()

  const balanceCards = await db
    .select({
      uid: balanceCardsTable.uid,
      linkedAt: balanceCardsTable.linkedAt,
    })
    .from(balanceCardsTable)
    .where(eq(balanceCardsTable.userId, userId))
    .execute()
  const balanceCard = balanceCards.at(0)

  const etiPlayerLinks = await db
    .select({
      source: etiPlayerLinksTable.source,
      sourceKey: etiPlayerLinksTable.sourceKey,
      linkedAt: etiPlayerLinksTable.linkedAt,
    })
    .from(etiPlayerLinksTable)
    .where(eq(etiPlayerLinksTable.userId, userId))
    .orderBy(
      asc(etiPlayerLinksTable.linkedAt),
      asc(etiPlayerLinksTable.sourceKey),
    )
    .execute()

  const notificationMutes = await db
    .select({ area: notificationMutesTable.area })
    .from(notificationMutesTable)
    .where(eq(notificationMutesTable.userId, userId))
    .orderBy(asc(notificationMutesTable.area))
    .execute()

  const gameFollows = await db
    .select({ gameName: gameFollowsTable.gameName })
    .from(gameFollowsTable)
    .where(eq(gameFollowsTable.userId, userId))
    .orderBy(asc(gameFollowsTable.gameName))
    .execute()
  const homeLayout = await new HomeLayoutsRepository(db).find(userId)

  const feedback = await db
    .select({
      id: feedbackTable.id,
      username: feedbackTable.username,
      feedback: feedbackTable.feedback,
      ratingFood: feedbackTable.ratingFood,
      ratingNetwork: feedbackTable.ratingNetwork,
      ratingOrganisation: feedbackTable.ratingOrganisation,
      ratingOverall: feedbackTable.ratingOverall,
      createdAt: feedbackTable.createdAt,
      handledAt: feedbackTable.handledAt,
    })
    .from(feedbackTable)
    .where(eq(feedbackTable.userId, userId))
    .orderBy(asc(feedbackTable.id))
    .execute()

  const chatMessages = await db
    .select({
      id: chatMessagesTable.id,
      conversationId: chatMessagesTable.conversationId,
      conversationKind: chatConversationsTable.kind,
      conversationName: chatConversationsTable.name,
      body: chatMessagesTable.body,
      replyToMessageId: chatMessagesTable.replyToMessageId,
      createdAt: chatMessagesTable.createdAt,
      editedAt: chatMessagesTable.editedAt,
      deletedAt: chatMessagesTable.deletedAt,
    })
    .from(chatMessagesTable)
    .innerJoin(
      chatConversationsTable,
      eq(chatConversationsTable.id, chatMessagesTable.conversationId),
    )
    .where(eq(chatMessagesTable.authorId, userId))
    .orderBy(asc(chatMessagesTable.id))
    .execute()

  const chatMemberships = await db
    .select({
      conversationId: chatConversationsTable.id,
      conversationKind: chatConversationsTable.kind,
      conversationName: chatConversationsTable.name,
      ownerId: chatConversationsTable.ownerId,
      joinedAt: chatMembersTable.joinedAt,
    })
    .from(chatMembersTable)
    .innerJoin(
      chatConversationsTable,
      eq(chatConversationsTable.id, chatMembersTable.conversationId),
    )
    .where(eq(chatMembersTable.userId, userId))
    .orderBy(asc(chatConversationsTable.id))
    .execute()

  const chatReactions = await db
    .select({
      messageId: chatReactionsTable.messageId,
      emoji: chatReactionsTable.emoji,
    })
    .from(chatReactionsTable)
    .where(eq(chatReactionsTable.userId, userId))
    .orderBy(asc(chatReactionsTable.messageId), asc(chatReactionsTable.emoji))
    .execute()

  const chatBlocks = await db
    .select({
      blockedUserId: chatBlocksTable.blockedId,
      blockedUsername: usersTable.username,
      createdAt: chatBlocksTable.createdAt,
    })
    .from(chatBlocksTable)
    .innerJoin(usersTable, eq(usersTable.id, chatBlocksTable.blockedId))
    .where(eq(chatBlocksTable.blockerId, userId))
    .orderBy(asc(chatBlocksTable.createdAt), asc(chatBlocksTable.blockedId))
    .execute()

  const dutyAvailabilities = await db
    .select({
      start: dutyAvailabilitiesTable.start,
      end: dutyAvailabilitiesTable.end,
      note: dutyAvailabilitiesTable.note,
    })
    .from(dutyAvailabilitiesTable)
    .where(eq(dutyAvailabilitiesTable.userId, userId))
    .orderBy(
      asc(dutyAvailabilitiesTable.start),
      asc(dutyAvailabilitiesTable.id),
    )
    .execute()
  const dutyPreferences = await db
    .select({ text: dutyPreferencesTable.text })
    .from(dutyPreferencesTable)
    .where(eq(dutyPreferencesTable.userId, userId))
    .execute()

  const pushSubscriptions = await db
    .select({
      endpoint: pushSubscriptionsTable.endpoint,
      createdAt: pushSubscriptionsTable.createdAt,
    })
    .from(pushSubscriptionsTable)
    .where(eq(pushSubscriptionsTable.userId, userId))
    .orderBy(asc(pushSubscriptionsTable.id))
    .execute()

  const targetedAnnouncements = await db
    .select({
      announcementId: announcementsTable.id,
      message: announcementsTable.message,
      createdAt: announcementsTable.createdAt,
      isSilent: announcementUsersTable.isSilent,
    })
    .from(announcementUsersTable)
    .innerJoin(
      announcementsTable,
      eq(announcementsTable.id, announcementUsersTable.announcementId),
    )
    .where(eq(announcementUsersTable.userId, userId))
    .orderBy(asc(announcementsTable.createdAt), asc(announcementsTable.id))
    .execute()

  return {
    exportedAt: toIso(new Date()),
    profile: {
      ...profile,
      paidAt: toNullableIso(profile.paidAt),
      checkedInAt: toNullableIso(profile.checkedInAt),
    },
    orders: orders.map((order) => ({
      ...order,
      createdAt: toIso(order.createdAt),
      statusChangedAt: toIso(order.statusChangedAt),
      handedOutAt: toNullableIso(order.handedOutAt),
      items: orderItems
        .filter((item) => item.orderId === order.id)
        .map((item) => ({
          name: item.name,
          quantity: item.quantity,
          price: item.price,
          contents: item.contents,
        })),
    })),
    balanceTransactions: balanceTransactions.map((transaction) => ({
      id: transaction.id,
      amount: transaction.amount,
      kind: transaction.kind,
      orderId: transaction.orderId,
      foodRunId: transaction.foodRunId,
      createdAt: toIso(transaction.createdAt),
    })),
    foodRunShares: participations.map((share) => ({
      ...share,
      paidAt: toNullableIso(share.paidAt),
      lines: foodRunLines
        .filter((line) => line.foodRunId === share.foodRunId)
        .map(({ name, price, quantity, note }) => ({
          name,
          price,
          quantity,
          note,
        })),
    })),
    tournamentTeams: tournamentTeams.map((team) => ({
      ...team,
      joinedAt: toIso(team.joinedAt),
    })),
    pollVotes,
    boardPosts: boardPosts.map((post) => ({
      ...post,
      resolvedAt: toNullableIso(post.resolvedAt),
      lentAt: toNullableIso(post.lentAt),
      createdAt: toIso(post.createdAt),
    })),
    borrowedBoardPosts: borrowedBoardPosts.map((post) => ({
      ...post,
      lentAt: toNullableIso(post.lentAt),
      resolvedAt: toNullableIso(post.resolvedAt),
    })),
    helpDeskTickets: helpDeskTickets.map((ticket) => ({
      ...ticket,
      createdAt: toIso(ticket.createdAt),
      claimedAt: toNullableIso(ticket.claimedAt),
      closedAt: toNullableIso(ticket.closedAt),
    })),
    gameSearches: gameSearches.map(
      ({ creatorUserId, joinedAt, ...search }) => ({
        ...search,
        isCreator: creatorUserId === userId,
        joinedAt: toIso(joinedAt),
      }),
    ),
    seat: seat ?? null,
    timetableReminders: timetableReminders.map((reminder) => ({
      ...reminder,
      startsAt: toIso(reminder.startsAt),
    })),
    tournamentReminders: tournamentReminders.map((reminder) => ({
      ...reminder,
      sentForStart: toNullableIso(reminder.sentForStart),
    })),
    dutyShifts: dutyShifts.map((shift) => ({
      ...shift,
      start: toIso(shift.start),
      end: toIso(shift.end),
      offeredAt: toNullableIso(shift.offeredAt),
    })),
    hostedFoodRuns: hostedFoodRuns.map((run) => ({
      ...run,
      deadline: toIso(run.deadline),
      createdAt: toIso(run.createdAt),
      orderedAt: toNullableIso(run.orderedAt),
      deliveredAt: toNullableIso(run.deliveredAt),
    })),
    balanceCard: balanceCard
      ? { uid: balanceCard.uid, linkedAt: toIso(balanceCard.linkedAt) }
      : null,
    etiPlayerLinks: etiPlayerLinks.map((link) => ({
      ...link,
      linkedAt: toIso(link.linkedAt),
    })),
    notificationMutes: notificationMutes.map((mute) => mute.area),
    gameFollows: gameFollows.map((follow) => follow.gameName),
    homeLayout,
    feedback: feedback.map((entry) => ({
      ...entry,
      createdAt: toIso(entry.createdAt),
      handledAt: toNullableIso(entry.handledAt),
    })),
    chatMessages: chatMessages.map((message) => ({
      ...message,
      createdAt: toIso(message.createdAt),
      editedAt: toNullableIso(message.editedAt),
      deletedAt: toNullableIso(message.deletedAt),
    })),
    chatMemberships: chatMemberships.map(
      ({ ownerId, joinedAt, ...membership }) => ({
        ...membership,
        isOwner: ownerId === userId,
        joinedAt: toIso(joinedAt),
      }),
    ),
    chatReactions,
    chatBlocks: chatBlocks.map((block) => ({
      ...block,
      createdAt: toIso(block.createdAt),
    })),
    dutyAvailabilities: dutyAvailabilities.map((range) => ({
      ...range,
      start: toIso(range.start),
      end: toIso(range.end),
    })),
    dutyPreference: dutyPreferences.at(0)?.text ?? null,
    pushSubscriptions: pushSubscriptions.map((subscription) => ({
      endpoint: subscription.endpoint,
      createdAt: toIso(subscription.createdAt),
    })),
    targetedAnnouncements: targetedAnnouncements.map((announcement) => ({
      ...announcement,
      createdAt: toIso(announcement.createdAt),
    })),
    auditEntries: auditEntries.map((entry) => ({
      createdAt: toIso(entry.createdAt),
      method: entry.method,
      routeName: entry.routeName,
      url: entry.url,
      targetId: entry.targetId,
      change: entry.change,
    })),
  }
}

export default exportUserData

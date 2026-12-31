import type { MySql2Database } from 'drizzle-orm/mysql2'
import { gt, inArray, isNotNull, or } from 'drizzle-orm'
import { ChatConversationKind } from '@repo/shared/src/api/general/chat/chat.schema'
import HelpDeskTicketsRepository from '../../db/repository/HelpDeskTickets'
import ScreenPanelsRepository from '../../db/repository/ScreenPanels'
import itemsTable from '../../db/schema/orders/items'
import usersTable from '../../db/schema/users'
import downloadsTable from '../../db/schema/independent/downloads'
import etiPlayersTable from '../../db/schema/independent/etiPlayers'
import etiGameSessionsTable from '../../db/schema/independent/etiGameSessions'
import ordersTable from '../../db/schema/orders/orders'
import orderItemsTable from '../../db/schema/orders/orderItems'
import discountsTable from '../../db/schema/orders/discounts'
import discountTargetsTable from '../../db/schema/orders/discountTargets'
import balanceTransactionsTable from '../../db/schema/orders/balanceTransactions'
import seatingOccupantsTable from '../../db/schema/seating/seatingOccupants'
import tournamentsTable from '../../db/schema/tournament/tournaments'
import tournamentTeamsTable from '../../db/schema/tournament/tournamentTeams'
import tournamentTeamMembersTable from '../../db/schema/tournament/tournamentTeamMembers'
import tournamentMatchesTable from '../../db/schema/tournament/tournamentMatches'
import tournamentMatchTeamsTable from '../../db/schema/tournament/tournamentMatchTeams'
import tournamentRemindersTable from '../../db/schema/tournamentReminders'
import announcementsTable from '../../db/schema/independent/announcements'
import announcementUsersTable from '../../db/schema/announcementUsers'
import scheduledAnnouncementsTable, {
  scheduledAnnouncementTargetsTable,
} from '../../db/schema/scheduledAnnouncements'
import pollTable from '../../db/schema/poll/poll'
import pollItemsTable from '../../db/schema/poll/pollItems'
import pollVotesTable from '../../db/schema/poll/pollVotes'
import gameSearchTable from '../../db/schema/gameSearch'
import gameSearchUsersTable from '../../db/schema/gameSearchUsers'
import timetableTable from '../../db/schema/independent/timetable'
import timetableRemindersTable from '../../db/schema/timetableReminders'
import feedbackTable from '../../db/schema/independent/feedback'
import boardPostsTable from '../../db/schema/boardPosts'
import dutyShiftsTable from '../../db/schema/dutyShifts'
import dutyShiftSeriesTable from '../../db/schema/dutyShiftSeries'
import dutyAvailabilitiesTable from '../../db/schema/dutyAvailabilities'
import dutyPreferencesTable from '../../db/schema/dutyPreferences'
import helpDeskTicketsTable from '../../db/schema/helpDeskTickets'
import sponsorClicksTable from '../../db/schema/sponsorClicks'
import foodRunsTable from '../../db/schema/foodRuns/foodRuns'
import foodRunMenuItemsTable from '../../db/schema/foodRuns/foodRunMenuItems'
import foodRunParticipantsTable from '../../db/schema/foodRuns/foodRunParticipants'
import foodRunLinesTable from '../../db/schema/foodRuns/foodRunLines'
import gameServerStatusEventsTable from '../../db/schema/gameServerStatusEvents'
import chatConversationsTable from '../../db/schema/chat/chatConversations'
import chatMembersTable from '../../db/schema/chat/chatMembers'
import chatMessagesTable from '../../db/schema/chat/chatMessages'
import chatReactionsTable from '../../db/schema/chat/chatReactions'
import chatMentionsTable from '../../db/schema/chat/chatMentions'
import chatPinsTable from '../../db/schema/chat/chatPins'
import gameFollowsTable from '../../db/schema/gameFollows'
import webhookDeliveriesTable from '../../db/schema/webhookDeliveries'

export type Transaction = Parameters<
  Parameters<MySql2Database['transaction']>[0]
>[0]

// The wipe runs in a repeatable-read transaction. There a delete or update without an index to narrow it locks every
// row it scans and the gap after the last one until the commit, so a write into a table the wipe already emptied (a
// chat message in a kept room, a game search on a kept game, a report of the lan-server) waits for the commit and then
// lands in the next party, or fails on a foreign key the wipe removed. Read committed takes no gap locks, so such a row
// would commit behind the delete and survive into the next party. The cost: every write into a party table waits the
// seconds of the archive, and one that holds a row the wipe needs is rolled back as a deadlock.
export const WIPE_TRANSACTION_CONFIG = {
  isolationLevel: 'repeatable read',
} as const

// The children of each group come before their parents, so no delete waits on a cascade or trips a restrict
const WIPED_TABLES = [
  tournamentMatchTeamsTable,
  tournamentRemindersTable,
  tournamentTeamMembersTable,
  tournamentMatchesTable,
  tournamentTeamsTable,
  tournamentsTable,
  balanceTransactionsTable,
  foodRunLinesTable,
  foodRunParticipantsTable,
  foodRunMenuItemsTable,
  foodRunsTable,
  orderItemsTable,
  ordersTable,
  discountTargetsTable,
  discountsTable,
  pollVotesTable,
  pollItemsTable,
  pollTable,
  scheduledAnnouncementTargetsTable,
  scheduledAnnouncementsTable,
  announcementUsersTable,
  announcementsTable,
  gameSearchUsersTable,
  gameSearchTable,
  seatingOccupantsTable,
  etiGameSessionsTable,
  etiPlayersTable,
  timetableRemindersTable,
  timetableTable,
  feedbackTable,
  boardPostsTable,
  dutyShiftsTable,
  dutyShiftSeriesTable,
  dutyAvailabilitiesTable,
  dutyPreferencesTable,
  helpDeskTicketsTable,
  sponsorClicksTable,
  gameServerStatusEventsTable,
  chatReactionsTable,
  chatMentionsTable,
  chatPinsTable,
  chatMessagesTable,
  chatMembersTable,
  gameFollowsTable,
  webhookDeliveriesTable,
]

// Empties what belongs to one party and keeps what the next one reuses: users and groups, games, seating plans, the
// catalog, the cards, the settings and the webhooks, whose deliveries go. The discounts go: they name the dates of this
// party. A card's balance is the sum of its user's transactions, so it is 0 afterwards. The custom panels of the big
// screen belong to the party, so they go and the screenPanels setting loses their entries. It resolves with the stored
// paths of the help desk pictures and the panels' images
const wipeParty = async (tx: Transaction): Promise<string[]> => {
  // The pictures first: their file rows go with the rows that point at them, and the caller removes the files once the
  // transaction committed.
  const imagePaths = await new HelpDeskTicketsRepository(
    tx,
  ).removeAllImageFiles(tx)
  const panelImagePaths = await new ScreenPanelsRepository(tx).removeAll()
  // The matches point at each other; cut those links first, so the delete never depends on the order InnoDB visits
  // the rows in
  await tx
    .update(tournamentMatchesTable)
    .set({ nextMatchId: null, loserNextMatchId: null })
    .where(
      or(
        isNotNull(tournamentMatchesTable.nextMatchId),
        isNotNull(tournamentMatchesTable.loserNextMatchId),
      ),
    )
    .execute()
  for (const table of WIPED_TABLES) {
    await tx.delete(table).execute()
  }
  // The chat rooms stay as the staff set them up, only emptied; the groups and direct messages belong to the party.
  // The blocks stay, they belong to the users.
  await tx
    .delete(chatConversationsTable)
    .where(
      inArray(chatConversationsTable.kind, [
        ChatConversationKind.GROUP,
        ChatConversationKind.DIRECT,
      ]),
    )
    .execute()
  await tx
    .update(chatConversationsTable)
    .set({ lastMessageId: null })
    .where(isNotNull(chatConversationsTable.lastMessageId))
    .execute()
  // The next party's first shortage of an item alerts again
  await tx
    .update(itemsTable)
    .set({ restockAlertedAt: null })
    .where(isNotNull(itemsTable.restockAlertedAt))
    .execute()
  // The downloads stay, their fetches belong to the party: the recap holds them by now
  await tx
    .update(downloadsTable)
    .set({ fetchCount: 0 })
    .where(gt(downloadsTable.fetchCount, 0))
    .execute()
  await tx
    .update(usersTable)
    .set({ paidAt: null, checkedInAt: null, doNotDisturbUntil: null })
    .where(
      or(
        isNotNull(usersTable.paidAt),
        isNotNull(usersTable.checkedInAt),
        isNotNull(usersTable.doNotDisturbUntil),
      ),
    )
    .execute()
  return [...imagePaths, ...panelImagePaths]
}

export default wipeParty

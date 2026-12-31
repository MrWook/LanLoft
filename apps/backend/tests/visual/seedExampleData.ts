import { MySql2Database } from 'drizzle-orm/mysql2'
import { eq, inArray } from 'drizzle-orm'
import bcrypt from 'bcrypt'
import { UserStatus } from '@repo/shared/src/api/typeList.schema'
import usersTable from '../../src/db/schema/users'
import permissionGroupsTable from '../../src/db/schema/permissionGroups'
import permissionsTable from '../../src/db/schema/permissions'
import settingsTable from '../../src/db/schema/independent/settings'
import timetableTable from '../../src/db/schema/independent/timetable'
import filesTable from '../../src/db/schema/independent/files'
import downloadsTable from '../../src/db/schema/independent/downloads'
import gameServersTable from '../../src/db/schema/gameServers'
import gameServersInfoTable from '../../src/db/schema/gameServersInfo'
import etiPlayersTable, {
  EtiPlayerSource,
} from '../../src/db/schema/independent/etiPlayers'
import etiGameSessionsTable from '../../src/db/schema/independent/etiGameSessions'
import etiPlayerLinksTable from '../../src/db/schema/independent/etiPlayerLinks'
import feedbackTable from '../../src/db/schema/independent/feedback'
import announcementsTable from '../../src/db/schema/independent/announcements'
import announcementUsersTable from '../../src/db/schema/announcementUsers'
import pollTable from '../../src/db/schema/poll/poll'
import pollItemsTable from '../../src/db/schema/poll/pollItems'
import pollVotesTable from '../../src/db/schema/poll/pollVotes'
import tournamentsTable, {
  type TournamentsTableNew,
} from '../../src/db/schema/tournament/tournaments'
import tournamentTeamsTable from '../../src/db/schema/tournament/tournamentTeams'
import tournamentTeamMembersTable from '../../src/db/schema/tournament/tournamentTeamMembers'
import TournamentMatchesRepository from '../../src/db/repository/TournamentMatches'
import BalanceRepository from '../../src/db/repository/Balance'
import OrdersRepository from '../../src/db/repository/Orders'
import auditLogTable from '../../src/db/schema/auditLog'
import partiesTable from '../../src/db/schema/independent/parties'
import gameSearchTable from '../../src/db/schema/gameSearch'
import gameSearchUsersTable from '../../src/db/schema/gameSearchUsers'
import seatingPlansTable from '../../src/db/schema/seating/seatingPlans'
import seatingElementsTable from '../../src/db/schema/seating/seatingElements'
import seatingSeatsTable from '../../src/db/schema/seating/seatingSeats'
import seatingOccupantsTable from '../../src/db/schema/seating/seatingOccupants'
import paymentMethodsTable from '../../src/db/schema/orders/paymentMethods'
import itemsTable from '../../src/db/schema/orders/items'
import itemTagAssociationsTable from '../../src/db/schema/orders/itemTagAssociations'
import itemGroupsTable from '../../src/db/schema/orders/itemGroups'
import itemGroupAssociationsTable from '../../src/db/schema/orders/itemGroupAssociations'
import ordersTable from '../../src/db/schema/orders/orders'
import orderItemsTable from '../../src/db/schema/orders/orderItems'
import balanceTransactionsTable from '../../src/db/schema/orders/balanceTransactions'
import boardPostsTable from '../../src/db/schema/boardPosts'
import dutyShiftsTable from '../../src/db/schema/dutyShifts'
import helpDeskTicketsTable from '../../src/db/schema/helpDeskTickets'
import foodRunsTable from '../../src/db/schema/foodRuns/foodRuns'
import foodRunMenuItemsTable from '../../src/db/schema/foodRuns/foodRunMenuItems'
import foodRunParticipantsTable from '../../src/db/schema/foodRuns/foodRunParticipants'
import foodRunLinesTable from '../../src/db/schema/foodRuns/foodRunLines'
import chatConversationsTable from '../../src/db/schema/chat/chatConversations'
import chatMembersTable from '../../src/db/schema/chat/chatMembers'
import chatMessagesTable from '../../src/db/schema/chat/chatMessages'
import chatReactionsTable from '../../src/db/schema/chat/chatReactions'
import chatBlocksTable from '../../src/db/schema/chat/chatBlocks'
import screenPanelsTable from '../../src/db/schema/screenPanels'
import { ChatConversationKind } from '@repo/shared/src/api/general/chat/chat.schema'
import {
  FoodRunPayment,
  FoodRunStatus,
} from '@repo/shared/src/api/general/foodRuns/foodRunTypes'
import { HelpDeskCategory } from '@repo/shared/src/api/general/helpDesk/helpDeskFields.schema'
import gameServerStatusEventsTable from '../../src/db/schema/gameServerStatusEvents'
import { BoardPostKind } from '@repo/shared/src/api/general/board/boardFields.schema'
import {
  disputeResult,
  reportResult,
  setResult,
  startTournament,
} from '../../src/services/tournament/stateChanges'
import type {
  StateChange,
  TournamentState,
} from '../../src/services/tournament/types'
import {
  TournamentMatchStatus,
  TournamentMode,
  TournamentStatus,
} from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import { GameSearchStatus } from '@repo/shared/src/api/gaming/gameSearch/gameSearchTypes'
import {
  BalanceTransactionKind,
  OrderLineKind,
  OrderStatus,
  PaymentMethodKind,
} from '@repo/shared/src/api/general/orders/orderTypes'
import type { OrderLineContent } from '@repo/shared/src/api/general/orders/orderCatalog.schema'
import {
  SeatingElementKind,
  SeatingSide,
} from '@repo/shared/src/api/general/seating/seatingTypes'

// Content the seed (src/db/seedDb.ts) does not have, so every page of the visual regression tests shows
// something. Everything is fixed (names, dates, ids) because it ends up in the screenshots.
// The dates fall into the seeded LAN party (2019-11-21 to 2019-11-24), around the fixed clock of the
// screenshots (2019-11-22 14:00 Europe/Berlin), so the timetable shows past, running and upcoming events.
export default async function seedExampleData(
  db: MySql2Database,
  adminPassword: string,
) {
  // a low cost keeps the startup fast, logging in compares against any cost
  const passwordHash = await bcrypt.hash(adminPassword, 4)

  await db
    .update(usersTable)
    // the seed has the admin replace its password first, the screenshots show the pages behind that
    .set({ password: passwordHash, mustChangePassword: false })
    .where(eq(usersTable.username, 'admin'))
    .execute()

  // the livestream page shows its player only with a stream, which it loads once the viewer presses play
  await db
    .update(settingsTable)
    .set({ value: 'http://stream.lan/live/lanloft.flv' })
    .where(eq(settingsTable.name, 'livestreamUrl'))
    .execute()

  // the login dialog offers the sign-up only while it is on, the approval stays on as seeded
  await db
    .update(settingsTable)
    .set({ value: 'true' })
    .where(eq(settingsTable.name, 'selfRegistration'))
    .execute()

  // the settings page shows the party simulation card only while it is available, it stays stopped
  await db
    .update(settingsTable)
    .set({ value: 'true' })
    .where(eq(settingsTable.name, 'simulationAvailable'))
    .execute()

  // the screenshots go into the English docs, so the rules, the FAQ and the game guides show their English rows
  await db
    .update(settingsTable)
    .set({ value: 'en' })
    .where(eq(settingsTable.name, 'language'))
    .execute()

  await db
    .insert(usersTable)
    .values([
      {
        username: 'orga',
        password: passwordHash,
        status: UserStatus.ACTIVE,
        isSuper: false,
        permissionGroupId: 1,
        // the attendee list shows a nickname with a clan tag and the handles
        nickname: 'Orga Olli',
        clanTag: 'LAN',
        discord: 'olli#4711',
        steam: 'orga_olli',
        // the entrance desk shows him paid and checked in
        paidAt: new Date('2019-11-22T08:00:00Z'),
        checkedInAt: new Date('2019-11-22T08:30:00Z'),
      },
      {
        username: 'anna',
        password: passwordHash,
        status: UserStatus.ACTIVE,
        isSuper: false,
        permissionGroupId: 2,
        // the user dialog shows the flag ticked, and the profile its warning once anna logs in
        mustChangePassword: true,
        battleNet: 'Anna#2026',
        // the entrance desk shows her paid and not yet checked in
        paidAt: new Date('2019-11-22T09:00:00Z'),
      },
      {
        username: 'ben',
        password: passwordHash,
        status: UserStatus.REGISTERED,
        isSuper: false,
        permissionGroupId: 2,
      },
      {
        username: 'troll',
        password: passwordHash,
        status: UserStatus.BLOCKED,
        isSuper: false,
        permissionGroupId: 2,
      },
    ])
    .execute()

  // A group of its own after the eight predefined groups of the seed, without users, so the users page stays as it is.
  // It holds the whole first area of its dialog and part of the second, shown checked and partly checked.
  await db
    .insert(permissionGroupsTable)
    .values({ id: 9, name: 'Helpers' })
    .execute()
  await db
    .insert(permissionsTable)
    .values(
      [
        'pollCreate',
        'pollEdit',
        'pollClose',
        'pollDelete',
        'pollVote',
        'announcementsCreate',
      ].map((routeName) => ({ routeName, permissionGroupId: 9 })),
    )
    .execute()

  await db
    .insert(timetableTable)
    .values([
      {
        title: 'Doors & setup',
        details: 'Find your seat, set up your PC, test the network',
        start: new Date('2019-11-21T15:00:00Z'),
        end: new Date('2019-11-21T18:00:00Z'),
      },
      {
        title: 'Counter-Strike: Source Tournament',
        details: '5on5, sign up with the orga by 1 pm',
        start: new Date('2019-11-22T12:00:00Z'),
        end: new Date('2019-11-22T16:00:00Z'),
      },
      {
        title: 'Trackmania Time Attack',
        details: 'The fastest lap on the tournament track wins',
        start: new Date('2019-11-22T18:00:00Z'),
        end: new Date('2019-11-22T20:00:00Z'),
      },
      {
        title: 'Warcraft 3 Tournament',
        details: '1on1, Best of 3',
        start: new Date('2019-11-23T10:00:00Z'),
        end: new Date('2019-11-23T14:00:00Z'),
      },
      {
        title: 'Award ceremony',
        details: '',
        start: new Date('2019-11-24T10:00:00Z'),
        end: new Date('2019-11-24T11:00:00Z'),
      },
    ])
    .execute()

  // The previews reuse the game covers in src/public/images/eti, so nothing is written to the public folder.
  // The downloadable files do not exist, the screenshots never fetch them (so the downloads show no file size).
  await db
    .insert(filesTable)
    .values([
      {
        id: 1,
        name: 'css-lan-patch.zip',
        filePath: '/files/css-lan-patch.zip',
      },
      { id: 2, name: 'css.webp', filePath: '/images/eti/css.webp' },
      {
        id: 3,
        name: 'trackmania-nations-forever.exe',
        filePath: '/files/trackmania-nations-forever.exe',
      },
      {
        id: 4,
        name: 'trackmania.webp',
        filePath: '/images/eti/trackmania.webp',
      },
      { id: 5, name: 'wc3-maps.zip', filePath: '/files/wc3-maps.zip' },
      { id: 6, name: 'wc3.webp', filePath: '/images/eti/wc3.webp' },
      { id: 7, name: 'minecraft.webp', filePath: '/images/eti/minecraft.webp' },
      { id: 8, name: 'aoe2.webp', filePath: '/images/eti/aoe2.webp' },
    ])
    .execute()

  await db
    .insert(downloadsTable)
    .values([
      {
        name: 'Counter-Strike: Source LAN patch',
        description:
          'Required for the tournament: shows our servers in the LAN browser. Install it before your first match.',
        fileId: 1,
        imageId: 2,
        fetchCount: 42,
      },
      {
        name: 'Trackmania Nations Forever',
        description: 'Free full version. Install it and start it in LAN mode.',
        fileId: 3,
        imageId: 4,
        fetchCount: 17,
      },
      {
        name: 'Warcraft 3 tournament maps',
        description:
          "All maps of the tournament. Unpack them into the game's Maps/Download folder.",
        fileId: 5,
        imageId: 6,
        fetchCount: 8,
      },
      // a link with the size and checksum typed for it, which the card shows without a file
      {
        name: 'Minecraft Modpack',
        description: "The server's modpack, straight from the provider.",
        fileId: null,
        imageId: 7,
        fetchCount: 3,
        url: 'https://example.com/lanloft-modpack.zip',
        size: 1610612736,
        checksum:
          '9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08',
      },
      // a network share, which a browser cannot open, so the card shows its path to copy
      {
        name: 'Age of Empires II',
        description: 'Too big to upload, it is on the NAS.',
        fileId: null,
        imageId: 8,
        url: '\\\\lan-nas\\games\\aoe2',
      },
    ])
    .execute()

  // Inserted directly instead of through the API: the API starts polling the servers with gamedig,
  // which would overwrite the server info with whatever the (unreachable) addresses answer
  await db
    .insert(gameServersTable)
    .values([
      { id: 1, gamedigId: 'css', ip: '192.168.3.10', port: '27015' },
      { id: 2, gamedigId: 'minecraft', ip: '192.168.3.11', port: '25565' },
      {
        id: 3,
        gamedigId: 'unrealtournament2004',
        ip: '192.168.3.12',
        port: '7777',
      },
      {
        id: 4,
        gamedigId: 'teamspeak3',
        ip: '192.168.3.5',
        port: '9987',
        customServer: true,
      },
    ])
    .execute()

  // server 3 has no info, i.e. it is offline; custom servers are never queried and get an empty info
  await db
    .insert(gameServersInfoTable)
    .values([
      {
        serverId: 1,
        online: true,
        name: 'LanLoft #1 | Counter-Strike: Source',
        map: 'de_dust2',
        maxPlayers: 16,
        players: JSON.stringify(
          ['anna', 'ben', 'chris', 'dana'].map((name) => ({ name, raw: {} })),
        ),
        bots: '[]',
      },
      {
        serverId: 2,
        online: true,
        name: 'LanLoft Survival',
        map: 'world',
        maxPlayers: 20,
        players: JSON.stringify(
          ['greta', 'hans'].map((name) => ({ name, raw: {} })),
        ),
        bots: '[]',
      },
      {
        serverId: 4,
        name: '',
        map: '',
        maxPlayers: 0,
        players: '[]',
        bots: '[]',
      },
    ])
    .execute()

  // A different number of players per game, the playing list sorts by it and keeps ties in no fixed order
  const playing = [
    { etiGameId: 'css', players: ['anna', 'ben', 'chris', 'dana'] },
    { etiGameId: 'trackmania', players: ['emil', 'finn', 'greta'] },
    { etiGameId: 'minecraft', players: ['hans', 'ida'] },
    { etiGameId: 'wc3', players: ['jonas'] },
  ]
  const playerNames = playing.flatMap(({ etiGameId, players }) =>
    players.map((name, index) => ({ etiGameId, name, index })),
  )
  const [{ insertId: firstPlayerId }] = await db
    .insert(etiPlayersTable)
    .values(
      playerNames.map(({ etiGameId, name, index }) => ({
        source: EtiPlayerSource.ETI,
        sourceKey: `visual-${etiGameId}-${index}`,
        name,
        ip: `192.168.3.${100 + index}`,
        firstSeenAt: new Date('2019-11-22T11:00:00Z'),
        lastSeenAt: new Date('2019-11-22T12:55:00Z'),
      })),
    )
    .execute()
  // The ids of one multi-row insert follow each other. A player's chip shows since when it plays, so the sessions start
  // at a fixed time of the screenshots' day rather than the real clock of the backend.
  await db
    .insert(etiGameSessionsTable)
    .values(
      playerNames.map(({ etiGameId }, position) => ({
        playerId: firstPlayerId + position,
        etiGameId,
        startedAt: new Date('2019-11-22T11:00:00Z'),
      })),
    )
    .execute()
  // The attendee list finds a user's game only through a link, so anna's machine is linked to her. The machine of
  // jonas is orga's, so the playing page shows a linked chip with the nickname in place of the machine's name.
  const linkedUsers = await db
    .select({ id: usersTable.id, username: usersTable.username })
    .from(usersTable)
    .where(inArray(usersTable.username, ['anna', 'orga']))
    .execute()
  const linkedUserId = (username: string) =>
    linkedUsers.find((user) => user.username === username)!.id
  await db
    .insert(etiPlayerLinksTable)
    .values([
      {
        source: EtiPlayerSource.ETI,
        sourceKey: 'visual-css-0',
        userId: linkedUserId('anna'),
        linkedAt: new Date('2019-11-22T09:30:00Z'),
      },
      {
        source: EtiPlayerSource.ETI,
        sourceKey: 'visual-wc3-0',
        userId: linkedUserId('orga'),
        linkedAt: new Date('2019-11-22T09:45:00Z'),
      },
    ])
    .execute()

  await db
    .insert(feedbackTable)
    .values([
      {
        ip: '192.168.3.101',
        username: 'anna',
        feedback: 'The drinks flat rate is great, please do it again!',
        createdAt: new Date('2019-11-21T20:15:00Z'),
      },
      {
        ip: '192.168.3.102',
        username: 'Anonymous',
        feedback:
          'The internet was very slow last night. Could downloads be capped at night?',
        createdAt: new Date('2019-11-22T08:40:00Z'),
      },
    ])
    .execute()

  // The list only shows announcements from the day the LAN party starts on, the first two were posted on
  // Thursday (the home page shows their weekday), the others on the day of the fixed clock
  await db
    .insert(announcementsTable)
    .values([
      {
        message:
          'Welcome to the LAN! The Wi-Fi password is posted at the entrance.',
        createdAt: new Date('2019-11-21T18:00:00Z'),
      },
      {
        message: 'Please use headsets from midnight on.',
        createdAt: new Date('2019-11-21T21:30:00Z'),
      },
      {
        message: 'The pizza is here! Pick it up at the orga table.',
        createdAt: new Date('2019-11-22T11:47:00Z'),
      },
      {
        message: 'The Counter-Strike: Source tournament starts in 10 minutes.',
        createdAt: new Date('2019-11-22T12:50:00Z'),
      },
    ])
    .execute()

  // An open poll the admin has not voted on (the voting form), an open one the admin voted on (the results so far)
  // and a closed one. The backend runs on the real clock, so visual/poll.spec.ts hands the browser the list as a
  // backend at the fixed clock would answer it.
  const users = await db
    .select({ id: usersTable.id, username: usersTable.username })
    .from(usersTable)
    .execute()
  const userId = (username: string) =>
    users.find((user) => user.username === username)!.id

  // Announcements targeted at attendees, which the admin's home page leaves out and /admin/announcements lists with
  // their recipients: one for a single attendee, one for two, and one whose only recipient was deleted since
  await db
    .insert(announcementsTable)
    .values([
      {
        id: 5,
        message:
          'Your Pizza Margherita is ready. Please pick it up at the orga table.',
        createdAt: new Date('2019-11-22T12:05:00Z'),
        isTargeted: true,
      },
      {
        id: 6,
        message: 'Your match on server 2 starts in 5 minutes.',
        createdAt: new Date('2019-11-22T12:40:00Z'),
        isTargeted: true,
      },
      {
        id: 7,
        message: 'Your ticket is waiting at the entrance.',
        createdAt: new Date('2019-11-21T19:00:00Z'),
        isTargeted: true,
      },
    ])
    .execute()
  await db
    .insert(announcementUsersTable)
    .values([
      { announcementId: 5, userId: userId('anna') },
      { announcementId: 6, userId: userId('anna') },
      { announcementId: 6, userId: userId('ben') },
    ])
    .execute()

  await db
    .insert(pollTable)
    .values([
      {
        id: 1,
        title: 'When should the Counter-Strike: Source tournament start?',
        description: 'The time with the most votes goes into the timetable.',
        expires: new Date('2019-11-22T09:00:00Z'),
        createdAt: new Date('2019-11-21T19:00:00Z'),
        multiSelect: false,
      },
      {
        id: 2,
        title: 'What should we have for breakfast tomorrow?',
        description:
          'Pick as many as you like, the orga goes shopping tonight.',
        expires: new Date('2019-11-22T19:00:00Z'),
        createdAt: new Date('2019-11-22T08:00:00Z'),
        multiSelect: true,
      },
      {
        id: 3,
        title: 'Which game do we play tonight?',
        description: '',
        expires: new Date('2019-11-23T00:00:00Z'),
        createdAt: new Date('2019-11-22T11:00:00Z'),
        multiSelect: false,
      },
    ])
    .execute()

  await db
    .insert(pollItemsTable)
    .values([
      { id: 1, pollId: 1, name: '12:00' },
      { id: 2, pollId: 1, name: '13:00' },
      { id: 3, pollId: 1, name: '15:00' },
      { id: 4, pollId: 2, name: 'Bread rolls' },
      { id: 5, pollId: 2, name: 'Scrambled eggs' },
      { id: 6, pollId: 2, name: 'Muesli' },
      { id: 7, pollId: 2, name: 'Pancakes' },
      { id: 8, pollId: 3, name: 'Counter-Strike: Source' },
      { id: 9, pollId: 3, name: 'Trackmania Nations Forever' },
      { id: 10, pollId: 3, name: 'Warcraft 3' },
      { id: 11, pollId: 3, name: 'Unreal Tournament 2004' },
    ])
    .execute()

  const votes = [
    { pollId: 1, username: 'admin', itemIds: [1] },
    { pollId: 1, username: 'orga', itemIds: [2] },
    { pollId: 1, username: 'anna', itemIds: [1] },
    { pollId: 1, username: 'ben', itemIds: [1] },
    { pollId: 1, username: 'troll', itemIds: [3] },
    { pollId: 2, username: 'admin', itemIds: [4, 5] },
    { pollId: 2, username: 'orga', itemIds: [5] },
    { pollId: 2, username: 'anna', itemIds: [5, 7] },
    { pollId: 2, username: 'ben', itemIds: [4] },
    { pollId: 3, username: 'orga', itemIds: [8] },
    { pollId: 3, username: 'anna', itemIds: [10] },
  ]
  await db
    .insert(pollVotesTable)
    .values(
      votes.flatMap(({ pollId, username, itemIds }) =>
        itemIds.map((itemId) => ({ pollId, itemId, userId: userId(username) })),
      ),
    )
    .execute()

  await seedTournaments(db, userId)
  await seedSeating(db, userId)
  await seedGameSearches(db, userId)
  await seedOrders(db, userId)
  await seedBalance(db, userId)
  await seedBoard(db, userId)
  await seedDuty(db, userId)
  await seedHelpDesk(db, userId)
  await seedFoodRuns(db, userId)
  await seedChat(db, userId)
  await seedGameServerHistory(db)
  await seedParties(db)
  await seedAuditLog(db, userId)
  await seedScreenPanels(db)
}

// One custom panel of each kind for the big screen: text only, image only, and both. They show when the screenshot
// puts them into the rotation. The images reuse the game covers, like the downloads' previews.
const seedScreenPanels = async (db: MySql2Database) => {
  await db
    .insert(filesTable)
    .values([
      {
        id: 9,
        name: 'wc3reforged.webp',
        filePath: '/images/eti/wc3reforged.webp',
      },
      { id: 10, name: 'factorio.webp', filePath: '/images/eti/factorio.webp' },
    ])
    .execute()
  await db
    .insert(screenPanelsTable)
    .values([
      {
        id: 1,
        title: 'Wi-Fi',
        markup: 'Network **LanLoft**\n\nPassword: `frag-the-loft`',
        imageFileId: null,
        showFrom: null,
        showUntil: null,
        createdAt: new Date('2019-11-21T17:00:00Z'),
      },
      {
        id: 2,
        title: 'Tonight',
        markup: null,
        imageFileId: 9,
        showFrom: null,
        showUntil: null,
        createdAt: new Date('2019-11-21T17:05:00Z'),
      },
      {
        id: 3,
        title: 'Factorio session',
        markup:
          'Saturday from **14:00** in the back row.\n\n- Bring your own blueprints\n- The server runs the whole night\n- Ask at the help desk for the password',
        imageFileId: 10,
        showFrom: null,
        showUntil: null,
        createdAt: new Date('2019-11-21T17:10:00Z'),
      },
    ])
    .execute()
  // The public list sends only the panels the setting names, so the rotation names all three after the built-in
  // panels; the screenshots of the custom panels then pick one of them in the shared state.
  await db
    .update(settingsTable)
    .set({
      value:
        'nowNext,announcement,tournaments,playing,custom:1,custom:2,custom:3',
    })
    .where(eq(settingsTable.name, 'screenPanels'))
    .execute()
}

// A member of an example team: a guest by name or a user by username
type ExampleMember = string | { username: string }

interface ExampleTeam {
  id: number
  name: string
  seed: number | null
  members: ExampleMember[]
}

// A team's name, its score, the other team's score and name: ['A', 16, 9, 'B'] is a 16:9 of A against B
type ScoreResult = [string, number, number, string]

// The teams from the first id on, in the order of their seeds. The first `seeded` teams have a seed, the others none.
const exampleTeams = (
  firstId: number,
  entries: [name: string, members: ExampleMember[]][],
  seeded = entries.length,
): ExampleTeam[] =>
  entries.map(([name, members], index) => ({
    id: firstId + index,
    name,
    seed: index < seeded ? index + 1 : null,
    members,
  }))

// Teams of one guest each, named like the guest
const soloTeams = (firstId: number, names: string[]): ExampleTeam[] =>
  exampleTeams(
    firstId,
    names.map((name) => [name, [name]]),
  )

// Plays a tournament through the engine the way the routes do, every change at the same fixed time. The engine draws
// the matches and gives them their ids, so a match is found by its teams: the open one they play against each other.
const playTournament = (
  db: MySql2Database,
  tournamentId: number,
  teams: ExampleTeam[],
  now: Date,
  userId: (username: string) => number,
) => {
  const repository = new TournamentMatchesRepository(db)
  const apply = (change: (state: TournamentState) => StateChange) =>
    repository.applyChange(tournamentId, change, now)
  const idOf = (name: string) => {
    const team = teams.find((candidate) => candidate.name === name)
    if (!team) {
      throw new Error(`Tournament ${tournamentId} has no team ${name}`)
    }
    return team.id
  }
  const matchOf = async (names: string[]) => {
    const ids = names.map(idOf)
    const match = (await repository.findByTournament(tournamentId)).find(
      (candidate) =>
        !candidate.isBye &&
        candidate.status !== TournamentMatchStatus.DONE &&
        candidate.teams.length === ids.length &&
        candidate.teams.every((team) => ids.includes(team.teamId)),
    )
    if (!match) {
      throw new Error(
        `Tournament ${tournamentId} has no open match of ${names.join(', ')}`,
      )
    }
    return match
  }
  const scoresOf = ([first, firstScore, secondScore, second]: ScoreResult) => [
    { teamId: idOf(first), score: firstScore, rank: null },
    { teamId: idOf(second), score: secondScore, rank: null },
  ]

  return {
    start: () => apply((state) => startTournament(state, () => 0)),
    setScores: async (results: ScoreResult[]) => {
      for (const result of results) {
        const match = await matchOf([result[0], result[3]])
        await apply((state) =>
          setResult(state, String(match.id), scoresOf(result)),
        )
      }
    },
    // the user reports for their team, the result waits for the other team then
    report: async (username: string, result: ScoreResult) => {
      const match = await matchOf([result[0], result[3]])
      await apply((state) =>
        reportResult(
          state,
          String(match.id),
          userId(username),
          scoresOf(result),
        ),
      )
    },
    dispute: async (username: string, names: [string, string]) => {
      const match = await matchOf(names)
      await apply((state) =>
        disputeResult(state, String(match.id), userId(username)),
      )
    },
    // every heat of the round, its teams ranked in the order of the list
    rankRound: async (round: number, order: string[]) => {
      const ids = order.map(idOf)
      const heats = (await repository.findByTournament(tournamentId)).filter(
        (match) => match.round === round,
      )
      for (const heat of heats) {
        const ranked = [...heat.teams].sort(
          (a, b) => ids.indexOf(a.teamId) - ids.indexOf(b.teamId),
        )
        await apply((state) =>
          setResult(
            state,
            String(heat.id),
            ranked.map((team, index) => ({
              teamId: team.teamId,
              score: null,
              rank: index + 1,
            })),
          ),
        )
      }
    },
    setServer: async (names: [string, string], gameServerId: number) => {
      const match = await matchOf(names)
      await repository.setGameServer(tournamentId, match.id, gameServerId)
    },
  }
}

// The tournaments, one per mode page of the visual regression tests: 1 to 5 and 8 run, 6 takes sign-ups, 7 is
// over. Every team has a seed (6 only some), so the engine draws the same brackets every time.
const exampleTournaments: (TournamentsTableNew & {
  id: number
  teams: ExampleTeam[]
})[] = [
  {
    id: 1,
    name: 'Counter-Strike: Source 2on2',
    gameName: 'Counter-Strike: Source',
    mode: TournamentMode.SINGLE_ELIMINATION,
    teamSize: 2,
    minTeamSize: 2,
    maxTeams: 8,
    startsAt: new Date('2019-11-22T10:00:00Z'),
    description:
      'Two against two on aim_map and fy_iceworld, first to 16 rounds.',
    rules: '',
    settings: {},
    createdAt: new Date('2019-11-20T18:00:00Z'),
    // anna and the admin play the first semi-final against each other
    teams: exampleTeams(101, [
      ['Headshot Hamster', [{ username: 'anna' }, 'Kalle']],
      ['Mate & Moral', ['Jonas', 'Mika']],
      ['The Unstoppable Weekend Warriors', ['Ole', 'Fiete']],
      ['Lag Legends', ['Lena', 'Marie']],
      ['Basement Dwellers', [{ username: 'admin' }, 'Jojo']],
      ['Pizza Pending', ['Tim', 'Lars']],
      ['Camper Collective', ['Svenja', 'Pia']],
      ['Noscope Neighbours', ['Basti', 'Flo']],
    ]),
  },
  {
    id: 2,
    name: 'Quake 3 Arena Duel',
    gameName: 'Quake 3 Arena',
    mode: TournamentMode.DOUBLE_ELIMINATION,
    teamSize: 1,
    minTeamSize: 1,
    maxTeams: null,
    startsAt: new Date('2019-11-22T11:00:00Z'),
    description: 'One against one on q3dm17, 20 frags or 10 minutes.',
    rules: '',
    settings: {},
    createdAt: new Date('2019-11-20T18:10:00Z'),
    teams: soloTeams(201, [
      'Railgun Rudi',
      'Rocket Ronja',
      'xX_Camper_Xx',
      'Quad Damage Dieter',
      'Lightning Lotte',
      'Telefrag Tom',
    ]),
  },
  {
    id: 3,
    name: 'CS:GO Wingman Cup',
    gameName: 'Counter-Strike: Global Offensive',
    mode: TournamentMode.GROUPS_PLAYOFFS,
    teamSize: 2,
    minTeamSize: 2,
    maxTeams: 8,
    startsAt: new Date('2019-11-21T19:00:00Z'),
    description: 'Two groups, the best two of each group play for the cup.',
    rules: '',
    settings: { groupCount: 2, advancePerGroup: 2, thirdPlaceMatch: true },
    createdAt: new Date('2019-11-20T18:20:00Z'),
    teams: exampleTeams(301, [
      ['Dust2 Dudes', ['Nico', 'Paul']],
      ['Flashbang Family', ['Emma', 'Lotta']],
      ['Defuse Kit Deluxe', ['Hannes', 'Malte']],
      ['Smoke Signals', ['Jule', 'Merle']],
      ['Eco Round Heroes', ['Timo', 'Kevin']],
      ['Bomb Squad', ['Sarah', 'Nele']],
      ['Silent Steps', ['Moritz', 'Jan']],
      ['Last Second', ['Lisa', 'Tobi']],
    ]),
  },
  {
    id: 4,
    name: 'Blobby Volley 2 League',
    gameName: 'Blobby Volley 2',
    mode: TournamentMode.ROUND_ROBIN,
    teamSize: 1,
    minTeamSize: 1,
    maxTeams: null,
    startsAt: new Date('2019-11-22T09:00:00Z'),
    description: 'Everyone plays everyone, one set to 15 points.',
    rules: '',
    settings: {},
    createdAt: new Date('2019-11-20T18:30:00Z'),
    // a user who signs up alone plays as a team named like them
    teams: exampleTeams(401, [
      ['anna', [{ username: 'anna' }]],
      ['Blobby Boris', ['Blobby Boris']],
      ['orga', [{ username: 'orga' }]],
      ['Setter Sally', ['Setter Sally']],
      ['Spike Sam', ['Spike Sam']],
    ]),
  },
  {
    id: 5,
    name: 'FlatOut 2 Race Series',
    gameName: 'FlatOut 2',
    mode: TournamentMode.FFA_RANK_POINTS,
    teamSize: 1,
    minTeamSize: 1,
    maxTeams: 12,
    startsAt: new Date('2019-11-22T12:00:00Z'),
    description:
      'Three races in groups of three, the points of all races count.',
    rules: '',
    settings: { rounds: 3, matchSize: 3 },
    createdAt: new Date('2019-11-20T18:40:00Z'),
    teams: soloTeams(501, [
      'Nitro Nina',
      'Full Throttle Fran',
      'Crashtest Carsten',
      'Drift Dora',
      'Ramming Ralph',
      'Scrapyard Steve',
    ]),
  },
  {
    id: 6,
    name: 'Unreal Tournament 2004 – Capture the Flag 2on2',
    gameName: 'Unreal Tournament 2004',
    mode: TournamentMode.SINGLE_ELIMINATION,
    teamSize: 2,
    minTeamSize: 2,
    maxTeams: 8,
    startsAt: new Date('2019-11-23T14:00:00Z'),
    description:
      'Two against two on the classics **CTF-Face**, **CTF-BridgeOfFate** and **CTF-Maul**. ' +
      'Sign up as a team or join a team that is still one player short.',
    rules:
      '## How it works\n\n' +
      '- Best of 3, you take turns picking the maps\n' +
      '- 15 minute time limit, three flags win\n' +
      '- The match for third place runs alongside the final\n\n' +
      '## Allowed\n\n' +
      '- All weapons of the standard server\n' +
      '- Translocator\n\n' +
      'One player reports the result, the other team confirms it.',
    settings: { bestOf: 3, thirdPlaceMatch: true },
    createdAt: new Date('2019-11-21T20:00:00Z'),
    // three seeded teams, anna next to a guest and a team that misses its second player
    teams: exampleTeams(
      601,
      [
        ['Flak Cannon Fanclub', ['Mausi', 'Toni']],
        ['Redeemer Retirees', ['Grandpa Herbert', 'Grandpa Klaus']],
        ['Shock Combo Crew', ['Nils', 'Henrik']],
        ['Ananas Express', [{ username: 'anna' }, 'Lukas']],
        ['Lone Wolves', ['Paule']],
        ['Translocator Tourists', ['Fritzi', 'Ida']],
      ],
      3,
    ),
  },
  {
    id: 7,
    name: 'Age of Empires 2 – 1on1',
    gameName: 'Age of Empires 2',
    mode: TournamentMode.PLACEMENT_ELIMINATION,
    teamSize: 1,
    minTeamSize: 1,
    maxTeams: 8,
    startsAt: new Date('2019-11-21T18:00:00Z'),
    description: 'Arabia, best of 3. Every place is played out.',
    rules: '',
    settings: { bestOf: 3 },
    createdAt: new Date('2019-11-20T19:00:00Z'),
    teams: soloTeams(701, [
      'Mangonel Manni',
      'Trebuchet Trudi',
      'Wololo Willi',
      'Castle Rush Carla',
      'Scout Rush Sven',
      'Villager Vera',
    ]),
  },
  {
    id: 8,
    name: 'Warcraft 3 – Swiss 1on1',
    gameName: 'Warcraft 3: The Frozen Throne',
    mode: TournamentMode.SWISS,
    teamSize: 1,
    minTeamSize: 1,
    maxTeams: 8,
    startsAt: new Date('2019-11-22T11:00:00Z'),
    description:
      'Three Swiss rounds on Turtle Rock, best of 2, the best four play it out.',
    rules: '',
    settings: { bestOf: 2, topCut: 4 },
    createdAt: new Date('2019-11-20T20:00:00Z'),
    teams: soloTeams(801, [
      'Footman Frank',
      'Grunt Greta',
      'Ghoul Gustav',
      'Wisp Wanda',
      'Peasant Paul',
      'Peon Petra',
      'Acolyte Anton',
      'Archer Alma',
    ]),
  },
]

// The tournaments open their registration with all their teams signed up, then the engine starts and plays them
const seedTournaments = async (
  db: MySql2Database,
  userId: (username: string) => number,
) => {
  await db
    .insert(tournamentsTable)
    .values(
      exampleTournaments.map(({ teams: _teams, ...tournament }) => ({
        ...tournament,
        status: TournamentStatus.REGISTRATION,
        updatedAt: tournament.createdAt,
      })),
    )
    .execute()

  // the teams signed up a minute after each other, an hour after the tournament was created, so before it starts
  const signUps = exampleTournaments.flatMap(({ id, createdAt, teams }) =>
    teams.map((team, index) => ({
      tournamentId: id,
      team,
      at: new Date(createdAt.getTime() + (60 + index) * 60 * 1000),
    })),
  )
  await db
    .insert(tournamentTeamsTable)
    .values(
      signUps.map(({ tournamentId, team, at }) => ({
        id: team.id,
        tournamentId,
        name: team.name,
        seed: team.seed,
        createdAt: at,
      })),
    )
    .execute()
  // the first member is the captain
  await db
    .insert(tournamentTeamMembersTable)
    .values(
      signUps.flatMap(({ tournamentId, team, at }) =>
        team.members.map((member, index) => ({
          tournamentId,
          teamId: team.id,
          userId: typeof member === 'string' ? null : userId(member.username),
          guestName: typeof member === 'string' ? member : null,
          isCaptain: index === 0,
          joinedAt: at,
        })),
      ),
    )
    .execute()

  const play = (id: number, now: string) =>
    playTournament(
      db,
      id,
      exampleTournaments.find((tournament) => tournament.id === id)!.teams,
      new Date(now),
      userId,
    )

  // The quarter-finals are over. anna reported the first semi-final, which the admin's team has to confirm, on the
  // Counter-Strike: Source server. The other one waits for its result.
  const singleElimination = play(1, '2019-11-22T12:30:00Z')
  await singleElimination.start()
  await singleElimination.setScores([
    ['Headshot Hamster', 16, 9, 'Noscope Neighbours'],
    ['Lag Legends', 14, 16, 'Basement Dwellers'],
    ['Mate & Moral', 16, 12, 'Camper Collective'],
    ['The Unstoppable Weekend Warriors', 16, 14, 'Pizza Pending'],
  ])
  await singleElimination.report('anna', [
    'Headshot Hamster',
    16,
    11,
    'Basement Dwellers',
  ])
  await singleElimination.setServer(
    ['Headshot Hamster', 'Basement Dwellers'],
    1,
  )

  // The first two rounds of the winners bracket and a match of the losers bracket are played
  const doubleElimination = play(2, '2019-11-22T12:40:00Z')
  await doubleElimination.start()
  await doubleElimination.setScores([
    ['Quad Damage Dieter', 20, 17, 'Lightning Lotte'],
    ['xX_Camper_Xx', 12, 20, 'Telefrag Tom'],
    ['Railgun Rudi', 20, 8, 'Quad Damage Dieter'],
    ['Rocket Ronja', 20, 18, 'Telefrag Tom'],
    ['Telefrag Tom', 20, 15, 'Lightning Lotte'],
  ])

  // Both groups are over, each with a draw, and the first semi-final of the playoffs is played
  const groupsPlayoffs = play(3, '2019-11-22T12:50:00Z')
  await groupsPlayoffs.start()
  await groupsPlayoffs.setScores([
    ['Dust2 Dudes', 9, 4, 'Last Second'],
    ['Smoke Signals', 8, 8, 'Eco Round Heroes'],
    ['Dust2 Dudes', 9, 6, 'Eco Round Heroes'],
    ['Last Second', 9, 7, 'Smoke Signals'],
    ['Dust2 Dudes', 9, 7, 'Smoke Signals'],
    ['Eco Round Heroes', 9, 3, 'Last Second'],
    ['Flashbang Family', 9, 2, 'Silent Steps'],
    ['Defuse Kit Deluxe', 9, 7, 'Bomb Squad'],
    ['Flashbang Family', 7, 9, 'Bomb Squad'],
    ['Silent Steps', 3, 9, 'Defuse Kit Deluxe'],
    ['Flashbang Family', 9, 5, 'Defuse Kit Deluxe'],
    ['Bomb Squad', 8, 8, 'Silent Steps'],
    ['Dust2 Dudes', 9, 6, 'Defuse Kit Deluxe'],
  ])

  // Three of five rounds are played, orga disputes the result anna reported in the fourth
  const roundRobin = play(4, '2019-11-22T12:20:00Z')
  await roundRobin.start()
  await roundRobin.setScores([
    ['Blobby Boris', 15, 11, 'Spike Sam'],
    ['orga', 15, 13, 'Setter Sally'],
    ['anna', 15, 8, 'Spike Sam'],
    ['Blobby Boris', 12, 15, 'orga'],
    ['anna', 15, 10, 'Setter Sally'],
    ['Spike Sam', 15, 9, 'orga'],
  ])
  await roundRobin.report('anna', ['anna', 15, 13, 'orga'])
  await roundRobin.dispute('orga', ['anna', 'orga'])

  // Two of three races are over
  const ffa = play(5, '2019-11-22T12:55:00Z')
  await ffa.start()
  await ffa.rankRound(1, [
    'Nitro Nina',
    'Full Throttle Fran',
    'Crashtest Carsten',
    'Drift Dora',
    'Ramming Ralph',
    'Scrapyard Steve',
  ])
  await ffa.rankRound(2, [
    'Full Throttle Fran',
    'Ramming Ralph',
    'Nitro Nina',
    'Crashtest Carsten',
    'Scrapyard Steve',
    'Drift Dora',
  ])

  // Played to the end: the losers of each round play for the places behind the winners
  const placement = play(7, '2019-11-21T21:00:00Z')
  await placement.start()
  await placement.setScores([
    ['Castle Rush Carla', 2, 1, 'Scout Rush Sven'],
    ['Wololo Willi', 2, 0, 'Villager Vera'],
    ['Mangonel Manni', 2, 0, 'Castle Rush Carla'],
    ['Trebuchet Trudi', 1, 2, 'Wololo Willi'],
    ['Mangonel Manni', 2, 1, 'Wololo Willi'],
    ['Trebuchet Trudi', 2, 0, 'Castle Rush Carla'],
    ['Scout Rush Sven', 2, 1, 'Villager Vera'],
  ])

  // Two of three Swiss rounds are played, with an upset in the first and a draw in the second, so the third is drawn
  const swiss = play(8, '2019-11-22T13:00:00Z')
  await swiss.start()
  await swiss.setScores([
    ['Footman Frank', 2, 0, 'Peasant Paul'],
    ['Grunt Greta', 0, 2, 'Peon Petra'],
    ['Ghoul Gustav', 2, 0, 'Acolyte Anton'],
    ['Wisp Wanda', 2, 0, 'Archer Alma'],
    ['Footman Frank', 2, 0, 'Ghoul Gustav'],
    ['Wisp Wanda', 2, 0, 'Peon Petra'],
    ['Grunt Greta', 2, 0, 'Peasant Paul'],
    ['Acolyte Anton', 1, 1, 'Archer Alma'],
  ])
}

// An element of the example venue: where it stands, its size and how many chairs go on which side
interface ExampleElement {
  kind: SeatingElementKind
  label?: string
  x: number
  y: number
  widthCm: number
  depthCm: number
  // in the order the seats are numbered
  seats?: [SeatingSide, number][]
}

// A column of tables of one size, from the given top edges
const tableColumn = (
  x: number,
  ys: number[],
  size: { widthCm: number; depthCm: number },
  seats: [SeatingSide, number][],
): ExampleElement[] =>
  ys.map((y) => ({ kind: SeatingElementKind.TABLE, x, y, ...size, seats }))

const everySeven = Array.from({ length: 7 }, (_, index) => 160 + 140 * index)
const narrowTable = { widthCm: 70, depthCm: 140 }
const squareTable = { widthCm: 140, depthCm: 120 }

// The hall of sitzplatzBild.png: the stage at the top, the columns of tables below it, two walls
const exampleVenue: ExampleElement[] = [
  {
    kind: SeatingElementKind.AREA,
    label: 'Stage',
    x: 0,
    y: 0,
    widthCm: 1200,
    depthCm: 150,
  },
  ...tableColumn(130, [160, 340, 520], { widthCm: 80, depthCm: 180 }, [
    [SeatingSide.LEFT, 2],
  ]),
  ...tableColumn(260, [160, 340, 520], { widthCm: 80, depthCm: 180 }, [
    [SeatingSide.RIGHT, 2],
  ]),
  ...tableColumn(160, [700, 820, 940, 1060, 1180], squareTable, [
    [SeatingSide.LEFT, 1],
    [SeatingSide.RIGHT, 1],
  ]),
  ...tableColumn(510, everySeven, narrowTable, [[SeatingSide.LEFT, 1]]),
  ...tableColumn(640, everySeven, narrowTable, [[SeatingSide.RIGHT, 1]]),
  ...tableColumn(550, [1140], squareTable, [
    [SeatingSide.LEFT, 1],
    [SeatingSide.RIGHT, 1],
  ]),
  ...tableColumn(890, everySeven, narrowTable, [[SeatingSide.LEFT, 1]]),
  ...tableColumn(1020, [160, 300, 440], narrowTable, [[SeatingSide.RIGHT, 1]]),
  { kind: SeatingElementKind.WALL, x: 1120, y: 650, widthCm: 80, depthCm: 20 },
  { kind: SeatingElementKind.WALL, x: 450, y: 1420, widthCm: 750, depthCm: 30 },
]

// The active plan is the example venue with four attendees seated, next to an empty one. The public page is menu 6,
// which the menu seed activates like every entry.
const seedSeating = async (
  db: MySql2Database,
  userId: (username: string) => number,
) => {
  await db
    .insert(seatingPlansTable)
    .values([
      { id: 1, name: 'Hall', widthCm: 1200, depthCm: 1960, isActive: true },
      {
        id: 2,
        name: 'Gym',
        widthCm: 2000,
        depthCm: 3000,
        isActive: false,
      },
    ])
    .execute()

  // ids and labels count up in the order of the venue, the seats of a side from its start; the tables are named, so
  // the home page says at which one a seat is
  let seatId = 0
  let tableNumber = 0
  const seats: (typeof seatingSeatsTable.$inferInsert)[] = []
  const elements = exampleVenue.map(
    ({ seats: seatCounts, ...element }, index) => {
      const elementId = index + 1
      for (const [side, count] of seatCounts ?? []) {
        for (let position = 0; position < count; position += 1) {
          seatId += 1
          seats.push({
            id: seatId,
            elementId,
            side,
            position,
            label: String(seatId),
          })
        }
      }
      const label =
        element.kind === SeatingElementKind.TABLE
          ? `Table ${(tableNumber += 1)}`
          : ''
      return { id: elementId, planId: 1, label, ...element }
    },
  )
  await db.insert(seatingElementsTable).values(elements).execute()
  await db.insert(seatingSeatsTable).values(seats).execute()

  await db
    .insert(seatingOccupantsTable)
    .values([
      { seatId: 1, userId: userId('admin') },
      { seatId: 8, userId: userId('orga') },
      { seatId: 24, userId: userId('anna') },
      { seatId: 40, userId: userId('troll') },
    ])
    .execute()
}

// Three searches before the fixed clock of the screenshots (14:00 Europe/Berlin, the instants are UTC): an open one with
// a free place, which the home page lists, a full open one and a running one. The visual backend doesn't run the closer,
// so none of them closes. The admin created none, so the page offers them the add button, which a creator of an open or
// running search doesn't get. The page is menu 11, which the menu seed activates like every entry.
const seedGameSearches = async (
  db: MySql2Database,
  userId: (username: string) => number,
) => {
  const searches = [
    {
      id: 1,
      gameName: 'Counter-Strike 2',
      note: 'Wingman on de_dust2, meet at table C',
      maxPlayers: 4,
      status: GameSearchStatus.OPEN,
      creator: 'orga',
      createdAt: new Date('2019-11-22T12:40:00Z'),
      statusChangedAt: new Date('2019-11-22T12:40:00Z'),
      players: [
        { username: 'orga', joinedAt: new Date('2019-11-22T12:40:00Z') },
        { username: 'anna', joinedAt: new Date('2019-11-22T12:45:00Z') },
      ],
    },
    {
      id: 2,
      gameName: 'Rocket League',
      note: '',
      maxPlayers: 2,
      status: GameSearchStatus.OPEN,
      creator: 'ben',
      createdAt: new Date('2019-11-22T12:50:00Z'),
      statusChangedAt: new Date('2019-11-22T12:50:00Z'),
      players: [
        { username: 'ben', joinedAt: new Date('2019-11-22T12:50:00Z') },
        { username: 'troll', joinedAt: new Date('2019-11-22T12:52:00Z') },
      ],
    },
    {
      id: 3,
      gameName: 'Trackmania 2020',
      note: 'Campaign',
      maxPlayers: 4,
      status: GameSearchStatus.RUNNING,
      creator: 'anna',
      createdAt: new Date('2019-11-22T12:00:00Z'),
      statusChangedAt: new Date('2019-11-22T12:20:00Z'),
      players: [
        { username: 'anna', joinedAt: new Date('2019-11-22T12:00:00Z') },
        { username: 'admin', joinedAt: new Date('2019-11-22T12:05:00Z') },
        { username: 'ben', joinedAt: new Date('2019-11-22T12:10:00Z') },
      ],
    },
  ]

  await db
    .insert(gameSearchTable)
    .values(
      searches.map(({ players: _players, creator, ...search }) => ({
        ...search,
        creatorUserId: userId(creator),
      })),
    )
    .execute()
  await db
    .insert(gameSearchUsersTable)
    .values(
      searches.flatMap(({ id, players }) =>
        players.map(({ username, joinedAt }) => ({
          gameSearchId: id,
          userId: userId(username),
          joinedAt,
        })),
      ),
    )
    .execute()
}

// A line of an example order, as the order route stores it: the name, the price and a bundle's contents of the moment
type ExampleOrderLine =
  | { itemId: number; name: string; price: number; quantity: number }
  | {
      itemGroupId: number
      name: string
      price: number
      quantity: number
      contents: OrderLineContent[]
    }

// The contents of the bundles as an order keeps them, sorted by the items' names as the shop shows them
const pizzaMenuContents: OrderLineContent[] = [
  { itemId: 2, name: 'Cola', quantity: 1 },
  { itemId: 5, name: 'Pizza Margherita', quantity: 1 },
]
const snackPackContents: OrderLineContent[] = [
  { itemId: 4, name: 'Chips', quantity: 2 },
  { itemId: 1, name: 'Club-Mate', quantity: 1 },
]

// The shop with a sold out item (Cola, which also sells out the Pizza Combo), a few left (Chips) and unlimited ones, a
// payment method switched off since it was used, one paid from the balance (see seedBalance), and orders of the admin
// and the attendees in every status before the fixed clock of the screenshots (14:00 Europe/Berlin, the instants are
// UTC): three open ones for the counter's queue, one of them locked, and the admin's own on the shop page. The stock is
// what is left after the orders. Menus 7 and 23 show the pages.
const seedOrders = async (
  db: MySql2Database,
  userId: (username: string) => number,
) => {
  await db
    .insert(paymentMethodsTable)
    .values([
      { id: 1, name: 'Cash', isActive: true },
      { id: 2, name: 'PayPal', isActive: false },
      {
        id: 3,
        name: 'Balance',
        isActive: true,
        kind: PaymentMethodKind.BALANCE,
      },
    ])
    .execute()

  await db
    .insert(itemsTable)
    .values([
      {
        id: 1,
        name: 'Club-Mate',
        description: '0.5 l, chilled',
        price: 200,
        stock: 12,
      },
      { id: 2, name: 'Cola', description: '0.33 l can', price: 150, stock: 0 },
      {
        id: 3,
        name: 'Water',
        description: '0.5 l, still',
        price: 100,
        stock: null,
      },
      {
        id: 4,
        name: 'Chips',
        description: 'Paprika, 175 g',
        price: 150,
        stock: 3,
      },
      {
        id: 5,
        name: 'Pizza Margherita',
        description: 'Tomato, mozzarella, basil',
        price: 700,
        stock: null,
      },
      {
        id: 6,
        name: 'Pizza Salami',
        description: 'Tomato, mozzarella, salami',
        price: 800,
        stock: null,
      },
    ])
    .execute()

  // The tags have the fixed ids of ITEM_TAGS: 2 vegan, 3 caffeine, 5 gluten, 11 milk
  await db
    .insert(itemTagAssociationsTable)
    .values([
      { itemId: 1, itemTagId: 3 },
      { itemId: 3, itemTagId: 2 },
      { itemId: 4, itemTagId: 5 },
      { itemId: 4, itemTagId: 11 },
    ])
    .execute()

  await db
    .insert(itemGroupsTable)
    .values([
      {
        id: 1,
        name: 'Pizza Combo',
        description: 'A Pizza Margherita and a Cola',
        price: 800,
      },
      {
        id: 2,
        name: 'Snack Pack',
        description: 'For the long night',
        price: 450,
      },
    ])
    .execute()
  await db
    .insert(itemGroupAssociationsTable)
    .values([
      { itemGroupId: 1, itemId: 5, quantity: 1 },
      { itemGroupId: 1, itemId: 2, quantity: 1 },
      { itemGroupId: 2, itemId: 4, quantity: 2 },
      { itemGroupId: 2, itemId: 1, quantity: 1 },
    ])
    .execute()

  const orders: {
    id: number
    username: string
    paymentMethodId: number
    status: OrderStatus
    isLocked: boolean
    isPaid: boolean
    note: string
    createdAt: Date
    statusChangedAt: Date
    lines: ExampleOrderLine[]
  }[] = [
    {
      id: 1,
      username: 'anna',
      paymentMethodId: 1,
      status: OrderStatus.DONE,
      isLocked: false,
      isPaid: true,
      note: '',
      createdAt: new Date('2019-11-22T11:30:00Z'),
      statusChangedAt: new Date('2019-11-22T11:50:00Z'),
      lines: [
        {
          itemGroupId: 1,
          name: 'Pizza Combo',
          price: 800,
          quantity: 1,
          contents: pizzaMenuContents,
        },
        { itemId: 1, name: 'Club-Mate', price: 200, quantity: 1 },
      ],
    },
    {
      // PayPal was switched off since
      id: 2,
      username: 'orga',
      paymentMethodId: 2,
      status: OrderStatus.DONE,
      isLocked: false,
      isPaid: true,
      note: '',
      createdAt: new Date('2019-11-22T11:35:00Z'),
      statusChangedAt: new Date('2019-11-22T11:55:00Z'),
      lines: [{ itemId: 6, name: 'Pizza Salami', price: 800, quantity: 1 }],
    },
    {
      id: 3,
      username: 'ben',
      paymentMethodId: 1,
      status: OrderStatus.REJECTED,
      isLocked: false,
      isPaid: false,
      note: 'Extra cheese',
      createdAt: new Date('2019-11-22T11:45:00Z'),
      statusChangedAt: new Date('2019-11-22T12:00:00Z'),
      lines: [{ itemId: 6, name: 'Pizza Salami', price: 800, quantity: 2 }],
    },
    {
      // handed out, paid later
      id: 4,
      username: 'admin',
      paymentMethodId: 1,
      status: OrderStatus.DONE,
      isLocked: false,
      isPaid: false,
      note: '',
      createdAt: new Date('2019-11-22T11:50:00Z'),
      statusChangedAt: new Date('2019-11-22T12:10:00Z'),
      lines: [{ itemId: 1, name: 'Club-Mate', price: 200, quantity: 2 }],
    },
    {
      id: 5,
      username: 'ben',
      paymentMethodId: 1,
      status: OrderStatus.CANCELED,
      isLocked: false,
      isPaid: false,
      note: '',
      createdAt: new Date('2019-11-22T12:05:00Z'),
      statusChangedAt: new Date('2019-11-22T12:08:00Z'),
      lines: [{ itemId: 4, name: 'Chips', price: 150, quantity: 1 }],
    },
    {
      id: 6,
      username: 'orga',
      paymentMethodId: 1,
      status: OrderStatus.READY,
      isLocked: false,
      isPaid: true,
      note: '',
      createdAt: new Date('2019-11-22T12:20:00Z'),
      statusChangedAt: new Date('2019-11-22T12:45:00Z'),
      lines: [
        {
          itemGroupId: 2,
          name: 'Snack Pack',
          price: 450,
          quantity: 1,
          contents: snackPackContents,
        },
      ],
    },
    {
      // the counter has started on it, so anna can't cancel it anymore
      id: 7,
      username: 'anna',
      paymentMethodId: 1,
      status: OrderStatus.ORDERED,
      isLocked: true,
      isPaid: false,
      note: 'No basil',
      createdAt: new Date('2019-11-22T12:40:00Z'),
      statusChangedAt: new Date('2019-11-22T12:40:00Z'),
      lines: [{ itemId: 5, name: 'Pizza Margherita', price: 700, quantity: 2 }],
    },
    {
      // paid from the admin's balance when it was placed, see seedBalance
      id: 8,
      username: 'admin',
      paymentMethodId: 3,
      status: OrderStatus.ORDERED,
      isLocked: false,
      isPaid: true,
      note: "I'll pick it up at the counter",
      createdAt: new Date('2019-11-22T12:55:00Z'),
      statusChangedAt: new Date('2019-11-22T12:55:00Z'),
      lines: [
        { itemId: 3, name: 'Water', price: 100, quantity: 1 },
        { itemId: 4, name: 'Chips', price: 150, quantity: 1 },
      ],
    },
  ]

  await db
    .insert(ordersTable)
    .values(
      orders.map(({ lines: _lines, username, ...order }) => ({
        ...order,
        userId: userId(username),
        // a done order of the example was handed out when it became done
        handedOutAt:
          order.status === OrderStatus.DONE ? order.statusChangedAt : null,
      })),
    )
    .execute()
  // the lines' ids count up in the order of the orders, an order lists its lines by id
  await db
    .insert(orderItemsTable)
    .values(
      orders
        .flatMap(({ id: orderId, lines }) =>
          lines.map((line) => ({
            orderId,
            itemId: 'itemId' in line ? line.itemId : null,
            itemGroupId: 'itemGroupId' in line ? line.itemGroupId : null,
            name: line.name,
            price: line.price,
            // the example knows no discount
            listPrice: line.price,
            quantity: line.quantity,
            contents: 'contents' in line ? line.contents : null,
          })),
        )
        .map((line, index) => ({ id: index + 1, ...line })),
    )
    .execute()
}

// The admin's card, which the counter's screenshots scan
const exampleCardUid = '04A22B1C'

// The admin's balance, which pays for the orders of Balance: their card, a top-up of €20 at the counter, #8 paid from
// it when it was placed, #9 paid and canceled, which refunded it, and #10, a sale of the counter to the card. The
// repositories book them as the routes do, at fixed times before the clock of the screenshots, with items of unlimited
// stock; #8 is inserted with the other orders, so its payment is inserted as place books it. €15.50 are left.
const seedBalance = async (
  db: MySql2Database,
  userId: (username: string) => number,
) => {
  const admin = userId('admin')
  // the counter's staff
  const orga = userId('orga')
  const balances = new BalanceRepository(db)
  const orders = new OrdersRepository(db)

  const toppedUpAt = new Date('2019-11-22T11:30:00Z')
  await balances.linkCard(admin, exampleCardUid, toppedUpAt)
  await balances.book(
    admin,
    BalanceTransactionKind.TOP_UP,
    2000,
    orga,
    toppedUpAt,
  )
  await db
    .insert(balanceTransactionsTable)
    .values({
      userId: admin,
      // the total of #8, a Water and a Chips
      amount: -250,
      kind: BalanceTransactionKind.PAYMENT,
      orderId: 8,
      createdByUserId: admin,
      createdAt: new Date('2019-11-22T12:55:00Z'),
    })
    .execute()

  // #9, a Pizza Salami
  const { id: canceledId } = await orders.place(
    admin,
    {
      paymentMethodId: 3,
      note: '',
      lines: [{ kind: OrderLineKind.ITEM, id: 6, quantity: 1 }],
    },
    new Date('2019-11-22T12:15:00Z'),
  )
  await orders.cancel(canceledId, admin, new Date('2019-11-22T12:18:00Z'))
  // #10, two Water
  await orders.sell(
    orga,
    {
      paymentMethodId: 3,
      lines: [{ kind: OrderLineKind.ITEM, id: 3, quantity: 2 }],
      cardUid: exampleCardUid,
    },
    new Date('2019-11-22T12:35:00Z'),
  )
}

// The board with a post of every kind, all open: the backend runs on the real clock and leaves out a post resolved more
// than a day before it, so a resolved one would never show. The admin lent a thing to anna and borrowed one from her,
// so the page shows both lists of the admin's loans, and orga's free thing offers the lend dialog.
const seedBoard = async (
  db: MySql2Database,
  userId: (username: string) => number,
) => {
  const posts = [
    {
      id: 1,
      author: 'anna',
      kind: BoardPostKind.LOST,
      title: 'Black backpack',
      body: 'With a LanLoft patch, last seen at table B.\nPlease bring it to me!',
      createdAt: new Date('2019-11-22T07:40:00Z'),
    },
    {
      id: 2,
      author: 'orga',
      kind: BoardPostKind.FOUND,
      title: 'USB stick (32 GB)',
      body: 'Was next to the coffee machine, now at the entrance.',
      createdAt: new Date('2019-11-22T08:15:00Z'),
    },
    {
      id: 3,
      author: 'ben',
      kind: BoardPostKind.OFFER,
      title: 'Spare power strip',
      body: null,
      createdAt: new Date('2019-11-22T09:05:00Z'),
    },
    {
      id: 4,
      author: 'admin',
      kind: BoardPostKind.WANTED,
      title: 'Network cable 10 m',
      body: 'For the stream PC, only until Sunday is fine.',
      createdAt: new Date('2019-11-22T10:30:00Z'),
    },
    {
      id: 5,
      author: 'admin',
      kind: BoardPostKind.LEND,
      title: 'Xbox-Controller',
      body: 'Wired, for Rocket League.',
      createdAt: new Date('2019-11-21T18:00:00Z'),
      borrower: 'anna',
      lentAt: new Date('2019-11-22T11:30:00Z'),
    },
    {
      id: 6,
      author: 'anna',
      kind: BoardPostKind.LEND,
      title: 'Soldering iron',
      body: null,
      createdAt: new Date('2019-11-21T19:20:00Z'),
      borrower: 'admin',
      lentAt: new Date('2019-11-22T12:10:00Z'),
    },
    {
      id: 7,
      author: 'orga',
      kind: BoardPostKind.LEND,
      title: 'Spare mouse',
      body: 'Wired, in case yours gives up.',
      createdAt: new Date('2019-11-21T17:00:00Z'),
    },
  ]
  await db
    .insert(boardPostsTable)
    .values(
      posts.map(({ author, borrower, ...post }) => ({
        ...post,
        userId: userId(author),
        borrowerUserId: borrower === undefined ? null : userId(borrower),
      })),
    )
    .execute()
}

// The duty rota of the party's Friday and Saturday (Europe/Berlin, the instants are UTC): shifts before the fixed clock
// of the screenshots, two running at 14:00, later ones, one nobody has taken yet and one its holder offered up
const seedDuty = async (
  db: MySql2Database,
  userId: (username: string) => number,
) => {
  const shifts = [
    {
      id: 1,
      title: 'Entrance',
      user: 'orga',
      start: new Date('2019-11-22T07:00:00Z'),
      end: new Date('2019-11-22T11:00:00Z'),
      note: null,
    },
    {
      id: 2,
      title: 'Bar',
      user: 'anna',
      start: new Date('2019-11-22T11:00:00Z'),
      end: new Date('2019-11-22T15:00:00Z'),
      note: 'The cash box is in the cupboard behind the counter.',
    },
    {
      id: 3,
      title: 'Tech on call',
      user: 'admin',
      start: new Date('2019-11-22T12:00:00Z'),
      end: new Date('2019-11-22T18:00:00Z'),
      note: null,
    },
    {
      id: 4,
      title: 'Entrance',
      user: 'ben',
      start: new Date('2019-11-22T15:00:00Z'),
      end: new Date('2019-11-22T19:00:00Z'),
      note: null,
      offeredAt: new Date('2019-11-22T10:30:00Z'),
    },
    {
      id: 5,
      title: 'Night shift',
      user: null,
      start: new Date('2019-11-22T23:00:00Z'),
      end: new Date('2019-11-23T03:00:00Z'),
      note: 'Walk through the hall, leave the light in the corridor on.',
    },
    {
      id: 6,
      title: 'Breakfast',
      user: 'orga',
      start: new Date('2019-11-23T07:00:00Z'),
      end: new Date('2019-11-23T09:00:00Z'),
      note: null,
    },
  ]
  await db
    .insert(dutyShiftsTable)
    .values(
      shifts.map(({ user, ...shift }) => ({
        ...shift,
        userId: user === null ? null : userId(user),
      })),
    )
    .execute()
}

// The help requests before the fixed clock of the screenshots (14:00 Europe/Berlin, the instants are UTC): an open one
// with a seat, one in progress without a seat, and the admin's own, an open one and a closed one, so that the admin's
// "my requests" is not empty. The seats are the ones seedSeating gives the users.
const seedHelpDesk = async (
  db: MySql2Database,
  userId: (username: string) => number,
) => {
  await db
    .insert(helpDeskTicketsTable)
    .values([
      {
        id: 1,
        userId: userId('anna'),
        category: HelpDeskCategory.NETWORK,
        text: "My network cable gets no link, the switch doesn't blink.",
        seatLabel: '24',
        createdAt: new Date('2019-11-22T12:40:00Z'),
        queuedAt: new Date('2019-11-22T12:40:00Z'),
      },
      {
        id: 2,
        userId: userId('ben'),
        category: HelpDeskCategory.SUPPLIES,
        text: 'We are running out of power strips.',
        seatLabel: null,
        createdAt: new Date('2019-11-22T12:15:00Z'),
        queuedAt: new Date('2019-11-22T12:15:00Z'),
        claimedByUserId: userId('orga'),
        claimedAt: new Date('2019-11-22T12:20:00Z'),
      },
      {
        id: 3,
        userId: userId('admin'),
        category: HelpDeskCategory.OTHER,
        text: 'Where do I find the key to the storeroom?',
        seatLabel: '1',
        createdAt: new Date('2019-11-22T12:50:00Z'),
        queuedAt: new Date('2019-11-22T12:50:00Z'),
      },
      {
        id: 4,
        userId: userId('admin'),
        category: HelpDeskCategory.HARDWARE,
        text: 'The mouse at my seat jumps across the screen.',
        seatLabel: '1',
        createdAt: new Date('2019-11-22T10:00:00Z'),
        queuedAt: new Date('2019-11-22T10:00:00Z'),
        claimedByUserId: userId('orga'),
        claimedAt: new Date('2019-11-22T10:05:00Z'),
        closedAt: new Date('2019-11-22T10:30:00Z'),
      },
    ])
    .execute()
}

// An open food run of orga: started before the fixed clock of the screenshots, with a deadline far ahead, since the
// backend runs on the real clock and would close a run whose deadline passed. Three dishes and two people, the admin
// paying from the balance, so the list shows the admin's share, and anna paying cash with a note.
const seedFoodRuns = async (
  db: MySql2Database,
  userId: (username: string) => number,
) => {
  const runId = 9001
  await db
    .insert(foodRunsTable)
    .values({
      id: runId,
      title: "Pizza at Luigi's",
      description: 'Pickup around 7 pm, please pay the exact amount.',
      hostUserId: userId('orga'),
      deadline: new Date('2099-11-22T17:00:00Z'),
      status: FoodRunStatus.OPEN,
      createdAt: new Date('2019-11-22T12:30:00Z'),
    })
    .execute()
  await db
    .insert(foodRunMenuItemsTable)
    .values([
      { id: 9001, foodRunId: runId, name: 'Pizza Margherita', price: 750 },
      { id: 9002, foodRunId: runId, name: 'Pizza Salami', price: 850 },
      { id: 9003, foodRunId: runId, name: 'Tiramisu', price: 400 },
    ])
    .execute()
  await db
    .insert(foodRunParticipantsTable)
    .values([
      {
        foodRunId: runId,
        userId: userId('admin'),
        payment: FoodRunPayment.BALANCE,
      },
      {
        foodRunId: runId,
        userId: userId('anna'),
        payment: FoodRunPayment.CASH,
      },
    ])
    .execute()
  await db
    .insert(foodRunLinesTable)
    .values([
      {
        foodRunId: runId,
        userId: userId('admin'),
        menuItemId: 9002,
        quantity: 1,
      },
      {
        foodRunId: runId,
        userId: userId('admin'),
        menuItemId: 9003,
        quantity: 1,
      },
      {
        foodRunId: runId,
        userId: userId('anna'),
        menuItemId: 9001,
        quantity: 2,
        note: 'one without basil',
      },
    ])
    .execute()
}

// The chat of the screenshots, seen as the admin: the room of the seed with three chat messages, one of them by orga,
// whom the admin blocked, so it shows collapsed; and a chat group with a reply and reactions. Everything lies before
// the fixed clock and is read by the admin, so no unread badge draws on the page.
const seedChat = async (
  db: MySql2Database,
  userId: (username: string) => number,
) => {
  const rooms = await db
    .select({ id: chatConversationsTable.id })
    .from(chatConversationsTable)
    .where(eq(chatConversationsTable.kind, ChatConversationKind.ROOM))
    .limit(1)
    .execute()
  const room = rooms.at(0)
  if (!room) {
    throw new Error('The seed has no chat room.')
  }
  const groupId = 9001
  await db
    .insert(chatConversationsTable)
    .values({
      id: groupId,
      kind: ChatConversationKind.GROUP,
      name: 'Rocket League night',
      ownerId: userId('anna'),
      createdAt: new Date('2019-11-22T12:00:00Z'),
    })
    .execute()
  await db
    .insert(chatMessagesTable)
    .values([
      {
        id: 9001,
        conversationId: room.id,
        authorId: userId('anna'),
        body: 'Welcome to the party! Who is up for a round of **Mario Kart** later?',
        createdAt: new Date('2019-11-22T12:00:00Z'),
      },
      {
        id: 9002,
        conversationId: room.id,
        authorId: userId('orga'),
        body: 'Dinner is at 7 pm, the pizza is on its way.',
        createdAt: new Date('2019-11-22T12:02:00Z'),
      },
      {
        id: 9003,
        conversationId: room.id,
        authorId: userId('admin'),
        body: 'Sounds great, count me in.',
        createdAt: new Date('2019-11-22T12:05:00Z'),
      },
      {
        id: 9011,
        conversationId: groupId,
        authorId: userId('anna'),
        body: 'Rocket League tonight at 9?',
        createdAt: new Date('2019-11-22T12:10:00Z'),
      },
      {
        id: 9012,
        conversationId: groupId,
        authorId: userId('admin'),
        body: "Yes, I'll bring the second controller.",
        createdAt: new Date('2019-11-22T12:12:00Z'),
        replyToMessageId: 9011,
      },
      {
        id: 9013,
        conversationId: groupId,
        authorId: userId('anna'),
        body: 'Great, see you there.',
        createdAt: new Date('2019-11-22T12:15:00Z'),
      },
    ])
    .execute()
  await db
    .update(chatConversationsTable)
    .set({ lastMessageId: 9003 })
    .where(eq(chatConversationsTable.id, room.id))
    .execute()
  await db
    .update(chatConversationsTable)
    .set({ lastMessageId: 9013 })
    .where(eq(chatConversationsTable.id, groupId))
    .execute()
  await db
    .insert(chatMembersTable)
    .values([
      {
        conversationId: room.id,
        userId: userId('admin'),
        lastReadMessageId: 9003,
        joinedAt: new Date('2019-11-22T12:00:00Z'),
      },
      {
        conversationId: groupId,
        userId: userId('admin'),
        lastReadMessageId: 9013,
        joinedAt: new Date('2019-11-22T12:00:00Z'),
      },
      {
        conversationId: groupId,
        userId: userId('anna'),
        lastReadMessageId: 9013,
        joinedAt: new Date('2019-11-22T12:00:00Z'),
      },
    ])
    .execute()
  await db
    .insert(chatReactionsTable)
    .values([
      { messageId: 9011, userId: userId('admin'), emoji: '👍' },
      { messageId: 9011, userId: userId('anna'), emoji: '👍' },
      { messageId: 9012, userId: userId('anna'), emoji: '🎉' },
    ])
    .execute()
  await db
    .insert(chatBlocksTable)
    .values({
      blockerId: userId('admin'),
      blockedId: userId('orga'),
      createdAt: new Date('2019-11-22T12:01:00Z'),
    })
    .execute()
}

// The logged states of the polled servers 1 to 3, the custom server 4 is never polled. The backend answers the history
// by the real clock, so every page that does not rewrite it in the browser draws the last state as the whole strip;
// the server page of the screenshots gets the day before the fixed clock as visual/serverHistory.ts sends it.
const seedGameServerHistory = async (db: MySql2Database) => {
  await db
    .insert(gameServerStatusEventsTable)
    .values([
      { gameServerId: 1, online: true, at: new Date('2019-11-21T10:00:00Z') },
      { gameServerId: 2, online: true, at: new Date('2019-11-21T10:00:00Z') },
      { gameServerId: 2, online: false, at: new Date('2019-11-22T02:00:00Z') },
      { gameServerId: 2, online: true, at: new Date('2019-11-22T04:30:00Z') },
      { gameServerId: 3, online: true, at: new Date('2019-11-21T10:00:00Z') },
      { gameServerId: 3, online: false, at: new Date('2019-11-22T11:30:00Z') },
    ])
    .execute()
}

// One archived party for the Hall of Fame of the recap page: fixed dates and a fixed recap, never one built from the
// running data. The podium of the first tournament holds four names, the extra one shares third place.
const seedParties = async (db: MySql2Database) => {
  await db
    .insert(partiesTable)
    .values({
      id: 1,
      name: 'LanLoft 2018',
      start: new Date('2018-11-16T00:00:00Z'),
      end: new Date('2018-11-18T00:00:00Z'),
      createdAt: new Date('2018-11-19T10:00:00Z'),
      recap: {
        version: 1,
        topGames: [
          { name: 'Counter-Strike 2', players: 9 },
          { name: 'Trackmania', players: 5 },
        ],
        tournaments: [
          {
            name: 'CS2 Cup',
            game: 'Counter-Strike 2',
            podium: [
              { place: 1, name: 'Team Alpha' },
              { place: 2, name: 'Team Beta' },
              { place: 3, name: 'Team Gamma' },
              { place: 3, name: 'Team Delta' },
            ],
          },
        ],
        polls: [
          {
            question: 'Pizza or burgers?',
            options: [
              { label: 'Pizza', votes: 11 },
              { label: 'Burger', votes: 7 },
            ],
          },
        ],
        orders: {
          count: 42,
          topItems: [{ name: 'Cola', amount: 31 }],
        },
        attendees: { registered: 18, checkedIn: 16 },
      },
    })
    .execute()
}

// A few rows of the audit log before the fixed clock of the screenshots (the instants are UTC). The page opens on the
// staff, so the attendee's row only shows once its scope is switched. Menu 38 shows the page.
const seedAuditLog = async (
  db: MySql2Database,
  userId: (username: string) => number,
) => {
  const entries = [
    {
      id: 1,
      createdAt: new Date('2019-11-22T09:15:00Z'),
      username: 'orga',
      method: 'PUT',
      routeName: 'ordersAdminUpdate',
      url: '/api/admin/orders/:id/status',
      scope: 'staff' as const,
      targetId: 3,
      change: '{"status":{"from":"open","to":"ready"}}',
    },
    {
      id: 2,
      createdAt: new Date('2019-11-22T10:40:00Z'),
      username: 'admin',
      method: 'POST',
      routeName: 'ordersBalanceEdit',
      url: '/api/admin/orders/balance/:userId/transactions',
      scope: 'staff' as const,
      targetId: userId('anna'),
      change: '{"amount":500,"balance":{"from":1000,"to":1500}}',
    },
    {
      id: 3,
      createdAt: new Date('2019-11-22T11:25:00Z'),
      username: 'admin',
      method: 'DELETE',
      routeName: 'tournamentDelete',
      url: '/api/gaming/tournaments/:id',
      scope: 'staff' as const,
      // a deleted tournament is gone by definition, the seeded ones are 1 to 8
      targetId: 9,
      change: null,
    },
    {
      id: 4,
      createdAt: new Date('2019-11-22T12:10:00Z'),
      username: 'ben',
      method: 'POST',
      routeName: 'boardCreate',
      url: '/api/general/board',
      scope: 'attendee' as const,
      targetId: 2,
      change: '{"kind":"lost","title":"Bunch of keys"}',
    },
  ]
  await db
    .insert(auditLogTable)
    .values(
      entries.map((entry) => ({ ...entry, userId: userId(entry.username) })),
    )
    .execute()
}

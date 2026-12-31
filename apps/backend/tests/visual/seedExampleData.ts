import { MySql2Database } from 'drizzle-orm/mysql2'
import { eq } from 'drizzle-orm'
import bcrypt from 'bcrypt'
import { UserStatus } from '@repo/shared/src/api/typeList.schema'
import usersTable from '../../src/db/schema/users'
import timetableTable from '../../src/db/schema/independent/timetable'
import filesTable from '../../src/db/schema/independent/files'
import downloadsTable from '../../src/db/schema/independent/downloads'
import gameServersTable from '../../src/db/schema/gameServers'
import gameServersInfoTable from '../../src/db/schema/gameServersInfo'
import playingTable from '../../src/db/schema/independent/playing'
import feedbackTable from '../../src/db/schema/independent/feedback'
import announcementsTable from '../../src/db/schema/independent/announcements'
import pollTable from '../../src/db/schema/poll/poll'
import pollItemsTable from '../../src/db/schema/poll/pollItems'
import pollVotesTable from '../../src/db/schema/poll/pollVotes'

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
    .set({ password: passwordHash })
    .where(eq(usersTable.username, 'admin'))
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
      },
      {
        username: 'anna',
        password: passwordHash,
        status: UserStatus.ACTIVE,
        isSuper: false,
        permissionGroupId: 2,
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

  await db
    .insert(timetableTable)
    .values([
      {
        title: 'Einlass & Aufbau',
        details: 'Plätze suchen, Rechner aufbauen, Netzwerk testen',
        start: new Date('2019-11-21T15:00:00Z'),
        end: new Date('2019-11-21T18:00:00Z'),
      },
      {
        title: 'Counter-Strike: Source Turnier',
        details: '5on5, Anmeldung bis 13 Uhr bei der Orga',
        start: new Date('2019-11-22T12:00:00Z'),
        end: new Date('2019-11-22T16:00:00Z'),
      },
      {
        title: 'Trackmania Zeitjagd',
        details: 'Die schnellste Runde auf der Turnierstrecke gewinnt',
        start: new Date('2019-11-22T18:00:00Z'),
        end: new Date('2019-11-22T20:00:00Z'),
      },
      {
        title: 'Warcraft 3 Turnier',
        details: '1on1, Best of 3',
        start: new Date('2019-11-23T10:00:00Z'),
        end: new Date('2019-11-23T14:00:00Z'),
      },
      {
        title: 'Siegerehrung',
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
    ])
    .execute()

  await db
    .insert(downloadsTable)
    .values([
      {
        name: 'Counter-Strike: Source LAN-Patch',
        description:
          'Pflicht für das Turnier: zeigt unsere Server im LAN-Browser an. Vor dem ersten Match installieren.',
        fileId: 1,
        imageId: 2,
      },
      {
        name: 'Trackmania Nations Forever',
        description:
          'Kostenlose Vollversion. Installieren und im LAN-Modus starten.',
        fileId: 3,
        imageId: 4,
      },
      {
        name: 'Warcraft 3 Turnier-Maps',
        description:
          'Alle Maps des Turniers. In den Ordner Maps/Download des Spiels entpacken.',
        fileId: 5,
        imageId: 6,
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
  await db
    .insert(playingTable)
    .values(
      playing.flatMap(({ etiGameId, players }) =>
        players.map((player, index) => ({
          hash: `visual-${etiGameId}-${index}`,
          ip: `192.168.3.${100 + index}`,
          player,
          etiGameId,
        })),
      ),
    )
    .execute()

  await db
    .insert(feedbackTable)
    .values([
      {
        ip: '192.168.3.101',
        username: 'anna',
        feedback: 'Die Getränkeflat ist super, gerne wieder!',
        createdAt: new Date('2019-11-21T20:15:00Z'),
      },
      {
        ip: '192.168.3.102',
        username: 'Anonym',
        feedback:
          'Das Internet war gestern Abend sehr langsam. Könnte man Downloads nachts begrenzen?',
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
        message: 'Willkommen zur LAN! Das WLAN-Passwort hängt am Eingang.',
        createdAt: new Date('2019-11-21T18:00:00Z'),
      },
      {
        message: 'Bitte ab Mitternacht Headsets benutzen.',
        createdAt: new Date('2019-11-21T21:30:00Z'),
      },
      {
        message: 'Die Pizza ist da! Abholung am Orga-Tisch.',
        createdAt: new Date('2019-11-22T11:47:00Z'),
      },
      {
        message: 'Das Counter-Strike: Source Turnier startet in 10 Minuten.',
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

  await db
    .insert(pollTable)
    .values([
      {
        id: 1,
        title: 'Wann soll das Counter-Strike: Source Turnier starten?',
        description:
          'Die Uhrzeit mit den meisten Stimmen kommt in den Zeitplan.',
        expires: new Date('2019-11-22T09:00:00Z'),
        createdAt: new Date('2019-11-21T19:00:00Z'),
        multiSelect: false,
      },
      {
        id: 2,
        title: 'Was gibt es morgen zum Frühstück?',
        description:
          'Mehrere Antworten möglich, die Orga kauft heute Abend ein.',
        expires: new Date('2019-11-22T19:00:00Z'),
        createdAt: new Date('2019-11-22T08:00:00Z'),
        multiSelect: true,
      },
      {
        id: 3,
        title: 'Welches Spiel spielen wir heute Nacht?',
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
      { id: 1, pollId: 1, name: '12:00 Uhr' },
      { id: 2, pollId: 1, name: '13:00 Uhr' },
      { id: 3, pollId: 1, name: '15:00 Uhr' },
      { id: 4, pollId: 2, name: 'Brötchen' },
      { id: 5, pollId: 2, name: 'Rührei' },
      { id: 6, pollId: 2, name: 'Müsli' },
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
}

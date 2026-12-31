import { MySql2Database } from 'drizzle-orm/mysql2'
import settingsTable from '../schema/independent/settings'
import { DEFAULT_TIME_ZONE } from '../repository/Settings'
import { HOME_SECTIONS } from '@repo/shared/src/api/admin/settings/settingsTypes'

export default async function seedSettings(db: MySql2Database) {
  await db
    .insert(settingsTable)
    .values([
      {
        name: 'lanPartyStart',
        value: '2019-11-21',
      },
      {
        name: 'lanPartyEnd',
        value: '2019-11-24',
      },
      {
        // English, so an organizer who doesn't speak German can read the pages to switch it
        name: 'language',
        value: 'en',
      },
      {
        name: 'name',
        value: 'LanLoft',
      },
      {
        // the FLV stream of /gaming/livestream, empty while there is none
        name: 'livestreamUrl',
        value: '',
      },
      {
        // the IANA time zone of the LAN party, every date the frontend shows is in it
        name: 'timeZone',
        value: DEFAULT_TIME_ZONE,
      },
      {
        // whether visitors may sign up on their own, else only an admin creates accounts
        name: 'selfRegistration',
        value: 'false',
      },
      {
        // whether a signed up account waits as registered until an admin activates it
        name: 'selfRegistrationApproval',
        value: 'true',
      },
      {
        // the panels of the big screen at /screen in the order they rotate, by id
        name: 'screenPanels',
        value: 'nowNext,announcement,tournaments,playing',
      },
      {
        // the seconds a panel of the big screen stays on show, from 5 to 300
        name: 'screenInterval',
        value: '20',
      },
      {
        // whether every panel of the big screen shows a small QR code in its corner
        name: 'screenQrCorner',
        value: 'false',
      },
      {
        // whether a team of a tournament and a game search get a chat group of their members
        name: 'chatFeatureGroups',
        value: 'false',
      },
      {
        // whether the timetable lists the starts of the tournaments next to its own entries
        name: 'timetableShowTournaments',
        value: 'true',
      },
      {
        // the id of the read-only chat room that announcements to everyone are posted into, empty for none
        name: 'announcementsChatRoomId',
        value: '',
      },
      {
        // whether the party simulation may run; only the database changes it, no route or page does
        name: 'simulationAvailable',
        value: 'false',
      },
      {
        // the bearer token of the game server poll agent; empty means the server polls the game servers by itself
        name: 'gameServerPollAgentToken',
        value: '',
      },
      {
        // the default night of the push notifications as HH:mm, empty for none; a user may use their own hours
        name: 'quietHoursStart',
        value: '01:00',
      },
      {
        name: 'quietHoursEnd',
        value: '09:00',
      },
      {
        // the minutes an open help request waits before it reminds the duty, the orga after twice as many; 0 is off
        name: 'helpDeskReminderMinutes',
        value: '10',
      },
      {
        // the minutes before the start of a duty shift its holder is reminded; 0 is off
        name: 'dutyReminderMinutes',
        value: '15',
      },
      {
        // whether the counter closed the shop by hand; only the counter route and the reopener write it
        name: 'shopClosed',
        value: 'false',
      },
      {
        // what the counter tells the attendees about a closing by hand
        name: 'shopClosedReason',
        value: '',
      },
      {
        // the ISO UTC time the shop reopens by itself, empty for no time
        name: 'shopReopensAt',
        value: '',
      },
      {
        // the daily opening windows as HH:mm-HH:mm, comma separated, empty for always open
        name: 'shopOpeningHours',
        value: '',
      },
      {
        // the reopening the attendees were last told about, so a reopening is announced once
        name: 'shopOpenNotifiedAt',
        value: '',
      },
      {
        // the default order of the movable sections of the home page; a player may use their own
        name: 'homeSections',
        value: HOME_SECTIONS.join(','),
      },
    ])
    .execute()
}

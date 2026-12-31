import { MySql2Database } from 'drizzle-orm/mysql2'
import settingsTable from '../schema/independent/settings'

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
        name: 'language',
        value: 'de',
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
        value: 'Europe/Berlin',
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
    ])
    .execute()
}

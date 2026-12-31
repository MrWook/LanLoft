import { MySql2Database } from 'drizzle-orm/mysql2'
import settingsTable from '@repo/shared/src/db/schema/independent/settings'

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
    ])
    .execute()
}

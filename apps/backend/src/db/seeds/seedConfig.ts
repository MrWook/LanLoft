import { MySql2Database } from 'drizzle-orm/mysql2'
import configTable from '../schema/independent/config'

export default async function seedConfig(db: MySql2Database) {
  await db
    .insert(configTable)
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

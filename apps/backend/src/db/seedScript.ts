import mysql from 'mysql2/promise'
// eslint-disable-next-line import/no-extraneous-dependencies
import 'dotenv/config'
import { drizzle } from 'drizzle-orm/mysql2'
import seedSettings from './seeds/seedSettings'
import seedMarkupContent from './seeds/seedMarkupContent'
import seedMenu from './seeds/seedMenu'
import seedPermissionGroups from './seeds/seedPermissionGroups'
import seedPermissions from './seeds/seedPermissions'
import seedUsers from './seeds/seedUsers'
import seedGameInformation from './seeds/seedGameInformation'
import seedRules from './seeds/seedRules'

const run = async () => {
  const poolConnection = mysql.createPool({
    database: process.env.APP_MYSQL_DATABASE,
    host: process.env.APP_MYSQL_HOST,
    user: process.env.APP_MYSQL_USER,
    password: process.env.APP_MYSQL_PASSWORD,
    port: parseInt(process.env.APP_MYSQL_PORT, 10),
  })
  const db = drizzle(poolConnection)

  await seedSettings(db)
  await seedMarkupContent(db)
  await seedMenu(db)
  await seedPermissionGroups(db)
  await seedPermissions(db)
  await seedUsers(db)
  await seedGameInformation(db)
  await seedRules(db)

  await poolConnection.end()
}

// this is a script so its not needed to await the main run function
// eslint-disable-next-line @typescript-eslint/no-floating-promises
run()

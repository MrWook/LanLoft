import mysql from 'mysql2/promise'
import 'dotenv/config'
import { drizzle } from 'drizzle-orm/mysql2'
import seedDb from './seedDb'

const run = async () => {
  const poolConnection = mysql.createPool({
    database: process.env.APP_MYSQL_DATABASE,
    host: process.env.APP_MYSQL_HOST,
    user: process.env.APP_MYSQL_USER,
    password: process.env.APP_MYSQL_PASSWORD,
    port: parseInt(process.env.APP_MYSQL_PORT, 10),
  })
  const db = drizzle({ client: poolConnection })

  const { generatedAdminPassword } = await seedDb(
    db,
    process.env.APP_ADMIN_INITIAL_PASSWORD,
  )
  // only printed here, as the database keeps just its hash
  if (generatedAdminPassword) {
    console.log(
      `Seeded the super user "admin" with the password "${generatedAdminPassword}", change it after the first login`,
    )
  }

  await poolConnection.end()
}

// this is a script so its not needed to await the main run function
// eslint-disable-next-line @typescript-eslint/no-floating-promises
run()

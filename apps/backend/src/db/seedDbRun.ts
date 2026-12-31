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

  await seedDb(db)

  await poolConnection.end()
}

// this is a script so its not needed to await the main run function
// eslint-disable-next-line @typescript-eslint/no-floating-promises
run()

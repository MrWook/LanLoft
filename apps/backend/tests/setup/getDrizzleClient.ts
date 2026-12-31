import mysql from 'mysql2/promise'
import { drizzle, MySql2Database } from 'drizzle-orm/mysql2'

export interface DrizzleSetup {
  db: MySql2Database
  stop: () => Promise<void>
}

export default async function getDrizzleSetup(): Promise<DrizzleSetup> {
  const connection = await mysql.createConnection({
    host: process.env.TEST_DB_HOST!,
    port: Number(process.env.TEST_DB_PORT),
    user: process.env.TEST_DB_USER!,
    password: process.env.TEST_DB_PASSWORD!,
    database: process.env.TEST_DB_NAME!,
  })

  return {
    db: drizzle({ client: connection }),
    stop: async () => {
      if (connection) {
        await connection.end()
      }
    },
  }
}

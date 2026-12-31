import path from 'node:path'
import { randomUUID } from 'node:crypto'
import mysql from 'mysql2/promise'
import { drizzle, type MySql2Database } from 'drizzle-orm/mysql2'
import { migrate } from 'drizzle-orm/mysql2/migrator'

export interface IsolatedDatabase {
  db: MySql2Database
  // Another connection to the same database, for a spec that runs two transactions at once; stop closes it
  connect: () => Promise<MySql2Database>
  stop: () => Promise<void>
}

// A migrated database no other spec touches, for a spec that counts or empties whole tables. The test user may create
// the databases named `isolated_*` only (setupVitest).
export default async function createIsolatedDatabase(): Promise<IsolatedDatabase> {
  const name = `isolated_${randomUUID().replaceAll('-', '')}`
  const options = {
    host: process.env.TEST_DB_HOST!,
    port: Number(process.env.TEST_DB_PORT),
    user: process.env.TEST_DB_USER!,
    password: process.env.TEST_DB_PASSWORD!,
  }
  const admin = await mysql.createConnection(options)
  await admin.query(`CREATE DATABASE \`${name}\``)
  await admin.end()

  const connection = await mysql.createConnection({
    ...options,
    database: name,
  })
  const db = drizzle({ client: connection })
  await migrate(db, {
    migrationsFolder: path.join(__dirname, '../../src/db/migrations'),
  })

  const others: mysql.Connection[] = []

  return {
    db,
    connect: async () => {
      const other = await mysql.createConnection({ ...options, database: name })
      others.push(other)
      return drizzle({ client: other })
    },
    stop: async () => {
      await Promise.all(
        [connection, ...others].map(async (open) => {
          await open.end()
        }),
      )
      const cleanup = await mysql.createConnection(options)
      await cleanup.query(`DROP DATABASE \`${name}\``)
      await cleanup.end()
    },
  }
}

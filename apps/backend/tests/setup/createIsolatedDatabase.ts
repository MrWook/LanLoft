import path from 'node:path'
import { randomUUID } from 'node:crypto'
import mysql from 'mysql2/promise'
import { drizzle, type MySql2Database } from 'drizzle-orm/mysql2'
import { migrate } from 'drizzle-orm/mysql2/migrator'

export interface IsolatedDatabase {
  // the name of the database, for a spec that boots the full server on it (APP_MYSQL_DATABASE)
  name: string
  db: MySql2Database
  // Another connection to the same database, for a spec that runs two transactions at once; stop closes it
  connect: () => Promise<MySql2Database>
  stop: () => Promise<void>
}

// Every migration runs again for the new database, which takes longer than a hook may while the other specs keep the
// server busy, so the spec's beforeAll waits this long.
export const ISOLATED_DATABASE_TIMEOUT = 60_000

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

  const drop = async () => {
    const cleanup = await mysql.createConnection(options)
    await cleanup.query(`DROP DATABASE \`${name}\``)
    await cleanup.end()
  }

  const connection = await mysql.createConnection({
    ...options,
    database: name,
  })
  const db = drizzle({ client: connection })
  // A failed migration never reaches the spec's stop, so the database is dropped here, or it would outlive the run.
  try {
    await migrate(db, {
      migrationsFolder: path.join(__dirname, '../../src/db/migrations'),
    })
  } catch (error) {
    await connection.end()
    await drop()
    throw error
  }

  const others: mysql.Connection[] = []

  return {
    name,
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
      await drop()
    },
  }
}

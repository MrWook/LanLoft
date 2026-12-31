import mysql from 'mysql2/promise'
import { drizzle } from 'drizzle-orm/mysql2'
import { migrate } from 'drizzle-orm/mysql2/migrator'
import path from 'path'
import { mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import { isAgent } from 'std-env'
import createMariaDbContainer from './createMariaDbContainer'

export default async function setup() {
  // Every DDL statement of a migration syncs to the disk, and the full server and each isolated database run all
  // migrations while the other specs run, which made their hooks time out. The data of a test run may be lost anyway,
  // so it lives in memory.
  const container = await createMariaDbContainer('TESTCONTAINERS_MARIADB_PORT')
    .withTmpFs({ '/var/lib/mysql': 'rw' })
    .start()

  const connection = await mysql.createConnection({
    host: container.getHost(),
    port: container.getPort(),
    user: container.getUsername(),
    password: container.getUserPassword(),
    database: container.getDatabase(),
  })

  const db = drizzle({ client: connection })
  const migrationsFolder = path.join(__dirname, '../../src/db/migrations')
  await migrate(db, { migrationsFolder })

  await connection.end()

  // The full server (createServer) migrates and seeds fixed-id rows on boot,
  // so it gets its own database instead of racing the repository specs.
  const serverDatabase = 'server_test'
  const rootConnection = await mysql.createConnection({
    host: container.getHost(),
    port: container.getPort(),
    user: 'root',
    password: container.getRootPassword(),
  })
  await rootConnection.query(`CREATE DATABASE ${serverDatabase}`)
  await rootConnection.query(
    `GRANT ALL PRIVILEGES ON ${serverDatabase}.* TO '${container.getUsername()}'@'%'`,
  )
  // A spec that counts or empties whole tables creates a database of its own (`createIsolatedDatabase`), since the
  // repository specs share the first one and run in parallel
  await rootConnection.query(
    `GRANT ALL PRIVILEGES ON \`isolated\\_%\`.* TO '${container.getUsername()}'@'%'`,
  )
  // Lets a spec watch for a transaction that waits for a lock (information_schema.INNODB_TRX), so it can prove a lock
  // with a fixed order of events instead of a race
  await rootConnection.query(
    `GRANT PROCESS ON *.* TO '${container.getUsername()}'@'%'`,
  )
  await rootConnection.end()

  process.env.TEST_DB_HOST = container.getHost()
  process.env.TEST_DB_PORT = String(container.getPort())
  process.env.TEST_DB_NAME = container.getDatabase()
  process.env.TEST_DB_USER = container.getUsername()
  process.env.TEST_DB_PASSWORD = container.getUserPassword()
  process.env.APP_MYSQL_DATABASE = serverDatabase
  process.env.APP_MYSQL_HOST = process.env.TEST_DB_HOST
  process.env.APP_MYSQL_USER = process.env.TEST_DB_USER
  process.env.APP_MYSQL_PASSWORD = process.env.TEST_DB_PASSWORD
  process.env.APP_MYSQL_PORT = process.env.TEST_DB_PORT
  // the full server refuses to start without one; locally the .env has it, the CI has no .env
  process.env.APP_JWT_SECRET ??= 'test-secret'
  // the full server logs every request through pino, which writes to stdout past the reporter, so an agent (Claude
  // Code, Cursor, …) would read them all; `APP_LOG_LEVEL=info bun run test` shows them
  if (isAgent) {
    process.env.APP_LOG_LEVEL ??= 'silent'
  }
  // the full server empties the upload folder's .incoming on boot, which must not be the one of a running dev server
  const uploadDir = await mkdtemp(
    path.join(os.tmpdir(), 'lanloft-test-uploads-'),
  )
  process.env.APP_UPLOAD_DIR = uploadDir

  return async () => {
    await container.stop()
    await rm(uploadDir, { recursive: true, force: true })
  }
}

import { MariaDbContainer } from '@testcontainers/mariadb'
import mysql from 'mysql2/promise'
import { drizzle } from 'drizzle-orm/mysql2'
import { migrate } from 'drizzle-orm/mysql2/migrator'
import path from 'path'

export default async function setup() {
  const container = await new MariaDbContainer('mariadb:11.4.2').start()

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

  process.env.TEST_DB_HOST = container.getHost()
  process.env.TEST_DB_PORT = String(container.getPort())
  process.env.TEST_DB_NAME = container.getDatabase()
  process.env.TEST_DB_USER = container.getUsername()
  process.env.TEST_DB_PASSWORD = container.getUserPassword()

  return async () => {
    await container.stop()
  }
}

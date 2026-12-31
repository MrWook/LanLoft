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
  process.env.APP_MYSQL_DATABASE = process.env.TEST_DB_NAME
  process.env.APP_MYSQL_HOST = process.env.TEST_DB_HOST
  process.env.APP_MYSQL_USER = process.env.TEST_DB_USER
  process.env.APP_MYSQL_PASSWORD = process.env.TEST_DB_PASSWORD
  process.env.APP_MYSQL_PORT = process.env.TEST_DB_PORT

  return async () => {
    await container.stop()
  }
}

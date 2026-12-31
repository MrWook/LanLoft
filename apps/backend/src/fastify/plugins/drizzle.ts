import type { FastifyPluginAsync } from 'fastify'
import { drizzle } from 'drizzle-orm/mysql2'
import { migrate } from 'drizzle-orm/mysql2/migrator'
import mysql from 'mysql2/promise'
import fastifyPlugin from 'fastify-plugin'
import path from 'path'
import seedDb from '../../db/seedDb'
import SettingsRepository from '../../db/repository/Settings'

const drizzlePlugin: FastifyPluginAsync = async (fastify) => {
  const poolConnection = mysql.createPool({
    database: fastify.config.APP_MYSQL_DATABASE,
    host: fastify.config.APP_MYSQL_HOST,
    user: fastify.config.APP_MYSQL_USER,
    password: fastify.config.APP_MYSQL_PASSWORD,
    port: fastify.config.APP_MYSQL_PORT,
    charset: fastify.config.APP_STATIC.mysql.charset,
    timezone: fastify.config.APP_STATIC.mysql.timezone,
    connectionLimit: fastify.config.APP_STATIC.mysql.connectionLimit,
    multipleStatements: fastify.config.APP_STATIC.mysql.multipleStatements,
  })

  const db = drizzle({ client: poolConnection })

  fastify.decorate('db', db)

  fastify.addHook('onClose', async () => {
    await poolConnection.end()
  })

  fastify.log.info('Drizzle start migration')
  const migrationsFolder = path.join(__dirname, '../../db/migrations')
  // TODO make this a single client that is closed afterwards
  await migrate(db, { migrationsFolder })
  fastify.log.info('Drizzle finished migration')
  const settingsRepository = new SettingsRepository(db)
  const settings = await settingsRepository.findAll()
  if (settings.length === 0) {
    fastify.log.info('Drizzle start seeding')
    const { generatedAdminPassword } = await seedDb(
      db,
      fastify.config.APP_ADMIN_INITIAL_PASSWORD,
    )
    fastify.log.info('Drizzle finished seeding')
    // only printed here, as the database keeps just its hash; set APP_ADMIN_INITIAL_PASSWORD to keep it out of the log
    if (generatedAdminPassword) {
      fastify.log.warn(
        `Seeded the super user "admin" with the password "${generatedAdminPassword}", change it after the first login`,
      )
    }
  } else {
    fastify.log.info('Drizzle skipped seeding, the database is seeded already')
  }
}

export default fastifyPlugin(drizzlePlugin)

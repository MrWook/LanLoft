import type { FastifyPluginAsync } from 'fastify'
import { drizzle } from 'drizzle-orm/mysql2'
import mysql from 'mysql2/promise'
import fastifyPlugin from 'fastify-plugin'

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

  const db = drizzle(poolConnection)

  fastify.decorate('db', db)

  fastify.addHook('onClose', async () => {
    await poolConnection.end()
  })
}

export default fastifyPlugin(drizzlePlugin)

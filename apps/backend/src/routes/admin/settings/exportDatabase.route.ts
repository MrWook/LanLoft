import { exec } from 'child_process'
import util from 'util'
import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { randomUUID } from 'node:crypto'
import { exportDatabasePayloadSchema } from '@repo/shared/src/api/admin/settings/exportDatabase.schema'

const execPromise = util.promisify(exec)
const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Export database',
    tags: ['settings'],
    response: {
      200: exportDatabasePayloadSchema,
      404: { $ref: 'HttpError' },
    },
  }
  fastify.get(
    '/export-database',
    {
      schema,
      config: { isPermissionNeeded: true, name: 'settingsExportDatabase' },
    },
    async (request, reply) => {
      const filePath = `dump-${randomUUID()}.sql`
      const mysqlConfig = {
        host: fastify.config.APP_MYSQL_HOST,
        user: fastify.config.APP_MYSQL_USER,
        password: fastify.config.APP_MYSQL_PASSWORD,
        port: fastify.config.APP_MYSQL_PORT.toString(),
        database: fastify.config.APP_MYSQL_DATABASE,
      }

      await execPromise(
        `mysqldump --column-statistics=0 -u ${mysqlConfig.user} --password=${mysqlConfig.password} -h ${mysqlConfig.host} --port=${mysqlConfig.port} ${mysqlConfig.database} > ${filePath}`,
      )
      return reply.sendFile(filePath, '.')
    },
  )
}

export default routes

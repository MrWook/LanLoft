import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { exportDatabasePayloadSchema } from '@repo/shared/src/api/admin/settings/exportDatabase.schema'
import {
  dumpDatabase,
  toDatabaseConnection,
} from '../../../services/backup/databaseClient'
import { startSharedBackup } from '../../../services/backup/restoreLock'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Export database',
    tags: ['settings'],
    response: {
      200: exportDatabasePayloadSchema,
      404: { $ref: 'HttpError' },
      409: { $ref: 'HttpError' },
    },
  }
  fastify.get(
    '/export-database',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'settingsExportDatabase',
        // A read, but the dump holds every table, so who took it belongs in the log.
        audit: true,
      },
    },
    async (request, reply) => {
      // The async calls keep the event loop free, which the recursive removal of a large dump would block the longest
      const dumpDirectory = await fs.promises.mkdtemp(
        path.join(os.tmpdir(), 'lanloft-dump-'),
      )
      const removeDump = async () => {
        await fs.promises.rm(dumpDirectory, { recursive: true, force: true })
      }
      const filePath = path.join(dumpDirectory, 'dump.sql')

      // A restore drops the tables the dump reads, and the guard of the restore lets reads through, so the route
      // checks itself; a restore asked for while the dump runs is refused in turn, one of the command line too
      const connection = toDatabaseConnection(fastify.config)
      const backup = await startSharedBackup(connection)
      if (backup.status === 'refused') {
        await removeDump()
        throw fastify.customErrors[backup.reason]({
          origin: 'settingsExportDatabase',
        })
      }
      try {
        await dumpDatabase(connection, filePath)
      } catch (error) {
        await removeDump()
        throw error
      } finally {
        // The finished dump lies in the temporary folder, which a restore never touches
        await backup.finish()
      }

      const dumpStream = fs.createReadStream(filePath)
      // The response is already sent by then, so nobody waits for the removal and a failure only gets logged
      dumpStream.on('close', () => {
        removeDump().catch((error: unknown) => {
          request.log.error({ err: error }, 'Removing the database dump failed')
        })
      })
      return reply
        .type('application/sql')
        .header('content-disposition', 'attachment; filename="dump.sql"')
        .send(dumpStream)
    },
  )
}

export default routes

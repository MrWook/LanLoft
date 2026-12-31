import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { backupPayloadSchema } from '@repo/shared/src/api/admin/settings/backup.schema'
import { createBackup } from '../../../services/backup/createBackup'
import { toDatabaseConnection } from '../../../services/backup/databaseClient'
import { backupFileName } from '../../../services/backup/manifest'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Download a full backup of the database and the uploads',
    tags: ['settings'],
    response: {
      200: backupPayloadSchema,
      404: { $ref: 'HttpError' },
    },
  }
  fastify.get(
    '/backup',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'settingsBackup',
        // A read, but the archive holds every table and upload, so who took it belongs in the log.
        audit: true,
      },
    },
    async (request, reply) => {
      // The async calls keep the event loop free, which the recursive removal of a large archive would block the longest
      const backupDirectory = await fs.promises.mkdtemp(
        path.join(os.tmpdir(), 'lanloft-backup-download-'),
      )
      const removeBackup = async () => {
        await fs.promises.rm(backupDirectory, { recursive: true, force: true })
      }
      const now = new Date()
      const target = path.join(backupDirectory, 'backup.tar.gz')

      try {
        await createBackup({
          connection: toDatabaseConnection(fastify.config),
          uploadDir: fastify.config.APP_STATIC.uploadPaths.uploadPath,
          version: fastify.config.APP_VERSION,
          target,
          now,
        })
      } catch (error) {
        await removeBackup()
        throw error
      }

      const archiveStream = fs.createReadStream(target)
      // The response is already sent by then, so nobody waits for the removal and a failure only gets logged
      archiveStream.on('close', () => {
        removeBackup().catch((error: unknown) => {
          request.log.error({ err: error }, 'Removing the backup failed')
        })
      })
      return reply
        .type('application/gzip')
        .header(
          'content-disposition',
          `attachment; filename="${backupFileName(now)}"`,
        )
        .send(archiveStream)
    },
  )
}

export default routes

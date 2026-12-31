import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { backupPayloadSchema } from '@repo/shared/src/api/admin/settings/backup.schema'
import { createBackup } from '../../../services/backup/createBackup'
import { toDatabaseConnection } from '../../../services/backup/databaseClient'
import { backupFileName } from '../../../services/backup/manifest'
import {
  isRestoreRunning,
  startSharedBackup,
} from '../../../services/backup/restoreLock'
import {
  assertBackupFits,
  StorageFullError,
} from '../../../services/storage/assertBackupFits'
import { createDatabaseQuery } from '../../../services/storage/storageUsage'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Download a full backup of the database and the uploads',
    tags: ['settings'],
    response: {
      200: backupPayloadSchema,
      404: { $ref: 'HttpError' },
      409: { $ref: 'HttpError' },
      507: { $ref: 'HttpError' },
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
      // A restore drops the tables and swaps the uploads, so a backup taken meanwhile would look valid but hold a
      // mix. The guard of the restore lets reads through, so the route checks itself; a restore asked for while the
      // backup runs is refused in turn (startBackup below).
      if (isRestoreRunning()) {
        throw fastify.customErrors.restoreRunning({ origin: 'settingsBackup' })
      }
      // The archive is written to the temporary folder, so that is the disk that has to hold it, checked before
      // anything is written
      try {
        await assertBackupFits({
          uploadDir: fastify.config.APP_STATIC.uploadPaths.uploadPath,
          archiveDir: os.tmpdir(),
          query: createDatabaseQuery(fastify.db),
        })
      } catch (error) {
        if (error instanceof StorageFullError) {
          throw fastify.customErrors.storageFull({
            origin: 'settingsBackup',
            data: { needed: error.needed, free: error.free },
          })
        }
        throw error
      }
      // The async calls keep the event loop free, which the recursive removal of a large archive would block the longest
      const backupDirectory = await fs.promises.mkdtemp(
        path.join(os.tmpdir(), 'lanloft-backup-download-'),
      )
      const removeBackup = async () => {
        await fs.promises.rm(backupDirectory, { recursive: true, force: true })
      }
      const now = new Date()
      const target = path.join(backupDirectory, 'backup.tar.gz')

      // Counted only while the dump and the snapshot are read: the finished archive lies in the temporary folder,
      // which a restore never touches. The lock of the database also stops a restore of the command line.
      const connection = toDatabaseConnection(fastify.config)
      const backup = await startSharedBackup(connection)
      if (backup.status === 'refused') {
        await removeBackup()
        throw fastify.customErrors[backup.reason]({ origin: 'settingsBackup' })
      }
      try {
        await createBackup({
          connection,
          uploadDir: fastify.config.APP_STATIC.uploadPaths.uploadPath,
          version: fastify.config.APP_VERSION,
          target,
          now,
        })
      } catch (error) {
        await removeBackup()
        throw error
      } finally {
        await backup.finish()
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

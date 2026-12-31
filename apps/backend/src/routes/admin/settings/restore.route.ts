import type { MultipartFile } from '@fastify/multipart'
import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import {
  restoreBodySchema,
  restorePayloadSchema,
} from '@repo/shared/src/api/admin/settings/restore.schema'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { toDatabaseConnection } from '../../../services/backup/databaseClient'
import { holdRestoreLock } from '../../../services/backup/databaseLock'
import { BackupRefusedError } from '../../../services/backup/manifest'
import { scheduleRestart } from '../../../services/backup/restartServer'
import {
  acquireRestoreLock,
  isBackupRunning,
  releaseRestoreLock,
} from '../../../services/backup/restoreLock'
import {
  RestoreIncompleteError,
  restoreBackup,
} from '../../../services/backup/restoreBackup'
import { auditRequest } from '../../../services/auditLog/auditContext'
import checkUploadSpace from '../../../fastify/hooks/checkUploadSpace'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'Replace the database and the uploads with a backup, then restart the server',
    tags: ['settings'],
    body: restoreBodySchema,
    response: {
      200: restorePayloadSchema,
      400: { $ref: 'HttpError' },
      409: { $ref: 'HttpError' },
      507: { $ref: 'HttpError' },
      500: { $ref: 'HttpError' },
    },
    consumes: ['multipart/form-data'],
  }
  fastify.post(
    '/restore',
    {
      schema,
      // The extraction needs room for the whole archive while the old uploads are still there, so the length of the
      // request is a lower bound of what the restore needs
      onRequest: checkUploadSpace,
      config: {
        isPermissionNeeded: true,
        // The restore replaces everything, including the users and their groups, so no group is granted it
        isSuperOnly: true,
        name: 'settingsRestore',
        audit: true,
        // A backup carries every installer of the uploads, so it can be larger than the limit of one upload, and a
        // limit would only refuse it once all of it was sent
        multipartOptions: { limits: { fileSize: Infinity } },
      },
    },
    async (request, reply) => {
      const origin = 'settingsRestore'
      const part = request.body.backup as MultipartFile | undefined
      const archivePath = part ? fastify.receivedUploadPath(part) : undefined
      if (!archivePath) {
        throw fastify.customErrors.backupInvalid({ origin })
      }
      // A running backup would dump tables the import drops and tar a snapshot the swap removes
      if (isBackupRunning()) {
        throw fastify.customErrors.backupRunning({ origin })
      }
      const isLockAcquired = acquireRestoreLock()
      if (!isLockAcquired) {
        throw fastify.customErrors.restoreRunning({ origin })
      }
      // The lock of the database also sees the backups and restores of the command line. It is released only when
      // nothing was replaced; after a restore, whole or halfway, the process ends and its connection with it.
      const connection = toDatabaseConnection(fastify.config)
      let databaseLock: Awaited<ReturnType<typeof holdRestoreLock>>
      try {
        databaseLock = await holdRestoreLock(connection)
      } catch (error) {
        releaseRestoreLock()
        throw error
      }
      if (databaseLock.status === 'refused') {
        releaseRestoreLock()
        throw fastify.customErrors[databaseLock.reason]({ origin })
      }
      const releaseDatabaseLock = databaseLock.release

      // The audit row is written after the restore, into a users table that may give the requester's id to someone
      // else or to no one, so it names the requester only by name
      auditRequest(request, {
        isWithoutUserId: true,
        // isSuperOnly lets no request without a user get here
        change: { requestedBy: request.user?.username ?? null },
      })
      // A tick of the simulation or the lan-server sync during the import would write into the tables the import
      // drops; the simulation stays off, as the restart begins on the backup's setting
      const run = () =>
        fastify.partySimulation.suspend(async (stopSimulation) => {
          await stopSimulation()
          return restoreBackup({
            connection,
            uploadDir: fastify.config.APP_STATIC.uploadPaths.uploadPath,
            version: fastify.config.APP_VERSION,
            archivePath,
          })
        })
      try {
        const manifest = await (fastify.lanServerSync
          ? fastify.lanServerSync.pause(run)
          : run())
        // Tells every open page to reload, it flushes before the restart closes the server
        fastify.liveUpdates.publish([LiveUpdateTopic.SERVER_RESTART])
        // The users of the backup are others than the ones the sockets were opened for
        fastify.liveUpdates.closeAllUsers()
        scheduleRestart(fastify, reply)
        return { restoredAt: manifest.createdAt, version: manifest.version }
      } catch (error) {
        if (error instanceof RestoreIncompleteError) {
          // The database is part old, part new: the lock stays, so every write is refused until the restart, and the
          // server restarts as after a success, so nothing keeps running on the mixed data. The same file restored
          // again repairs it.
          request.log.error({ err: error }, 'The restore stopped halfway')
          fastify.liveUpdates.publish([LiveUpdateTopic.SERVER_RESTART])
          fastify.liveUpdates.closeAllUsers()
          scheduleRestart(fastify, reply)
          throw fastify.customErrors.restoreIncomplete({ origin })
        }
        // Nothing was replaced, so the server stays up for the next try
        releaseRestoreLock()
        await releaseDatabaseLock()
        if (error instanceof BackupRefusedError) {
          throw fastify.customErrors[error.code]({ origin })
        }
        throw error
      }
    },
  )
}

export default routes

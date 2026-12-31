import type { MultipartFile } from '@fastify/multipart'
import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import {
  restoreBodySchema,
  restorePayloadSchema,
} from '@repo/shared/src/api/admin/settings/restore.schema'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { toDatabaseConnection } from '../../../services/backup/databaseClient'
import { BackupRefusedError } from '../../../services/backup/manifest'
import { scheduleRestart } from '../../../services/backup/restartServer'
import {
  acquireRestoreLock,
  releaseRestoreLock,
} from '../../../services/backup/restoreLock'
import { restoreBackup } from '../../../services/backup/restoreBackup'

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
    },
    consumes: ['multipart/form-data'],
  }
  fastify.post(
    '/restore',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        // The restore replaces everything, including the users and their groups, so no group is granted it
        isSuperOnly: true,
        name: 'settingsRestore',
        audit: true,
      },
    },
    async (request, reply) => {
      const origin = 'settingsRestore'
      const part = request.body.backup as MultipartFile | undefined
      const archivePath = part ? fastify.receivedUploadPath(part) : undefined
      if (!archivePath) {
        throw fastify.customErrors.backupInvalid({ origin })
      }
      const isLockAcquired = acquireRestoreLock()
      if (!isLockAcquired) {
        throw fastify.customErrors.restoreRunning({ origin })
      }

      try {
        const manifest = await restoreBackup({
          connection: toDatabaseConnection(fastify.config),
          uploadDir: fastify.config.APP_STATIC.uploadPaths.uploadPath,
          version: fastify.config.APP_VERSION,
          archivePath,
        })
        // Tells every open page to reload, it flushes before the restart closes the server
        fastify.liveUpdates.publish([LiveUpdateTopic.SERVER_RESTART])
        scheduleRestart(fastify, reply)
        return { restoredAt: manifest.createdAt, version: manifest.version }
      } catch (error) {
        // Nothing was replaced, or the restore failed halfway: either way the server stays up for the next try
        releaseRestoreLock()
        if (error instanceof BackupRefusedError) {
          throw fastify.customErrors[error.code]({ origin })
        }
        throw error
      }
    },
  )
}

export default routes

import path from 'node:path'
import type { Config } from '../fastify/plugins/env'
import { createBackup } from '../services/backup/createBackup'
import { toDatabaseConnection } from '../services/backup/databaseClient'
import {
  assertBackupFits,
  StorageFullError,
} from '../services/storage/assertBackupFits'
import { formatBytes } from '../services/storage/formatBytes'
import type { DatabaseQuery } from '../services/storage/storageUsage'

export interface RunCreateBackupDependencies {
  config: Config
  query: DatabaseQuery
  log?: (message: string) => void
  assertFits?: typeof assertBackupFits
  create?: typeof createBackup
}

// The command line backup without its process handling, so the exit code is testable: 0 for an archive, 1 for one that
// would not fit
export const runCreateBackup = async (
  target: string,
  {
    config,
    query,
    log = console.error,
    assertFits = assertBackupFits,
    create = createBackup,
  }: RunCreateBackupDependencies,
): Promise<number> => {
  const targetPath = path.resolve(target)
  const uploadDir = config.APP_UPLOAD_DIR
  try {
    // the archive lands next to the target, which may sit on another disk than the uploads
    await assertFits({
      uploadDir,
      archiveDir: path.dirname(targetPath),
      query,
    })
  } catch (error) {
    if (error instanceof StorageFullError) {
      log(
        `Not enough free space for the backup: it needs ${formatBytes(error.needed)}, but only ${formatBytes(error.free)} are free where ${targetPath} is written.`,
      )
      return 1
    }
    throw error
  }
  await create({
    connection: toDatabaseConnection(config),
    uploadDir,
    version: config.APP_VERSION,
    target: targetPath,
    now: new Date(),
  })
  return 0
}

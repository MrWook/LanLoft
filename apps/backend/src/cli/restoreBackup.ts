import path from 'node:path'
import { toDatabaseConnection } from '../services/backup/databaseClient'
import { holdRestoreLock } from '../services/backup/databaseLock'
import { BackupRefusedError } from '../services/backup/manifest'
import {
  RestoreIncompleteError,
  restoreBackup,
} from '../services/backup/restoreBackup'
import loadConfig from './loadConfig'

// Usage: node -r esbuild-register src/cli/restoreBackup.ts <backup.tar.gz>
const run = async () => {
  const archive = process.argv[2]
  if (!archive) {
    console.error('Usage: restoreBackup <backup.tar.gz>')
    process.exitCode = 1
    return
  }
  const config = await loadConfig()
  const connection = toDatabaseConnection(config)
  // A backup of the running server or of another command reads the tables the import drops, and a second restore
  // would import over this one, so both hold a lock of the database that this one checks
  const databaseLock = await holdRestoreLock(connection)
  if (databaseLock.status === 'refused') {
    // Nothing was replaced, so the setup scripts start LanLoft again as after any other refusal
    console.error(
      databaseLock.reason === 'backupRunning'
        ? 'A backup is being created, try again once it is finished.'
        : 'Another restore is running, try again once it is finished.',
    )
    process.exitCode = 1
    return
  }
  let manifest: Awaited<ReturnType<typeof restoreBackup>>
  try {
    manifest = await restoreBackup({
      connection,
      uploadDir: config.APP_UPLOAD_DIR,
      version: config.APP_VERSION,
      archivePath: path.resolve(archive),
    })
  } finally {
    await databaseLock.release()
  }
  console.log(
    `Restored the backup of ${manifest.createdAt} (version ${manifest.version})`,
  )
}

run().catch((error: unknown) => {
  if (error instanceof RestoreIncompleteError) {
    // The database is part old, part new, and only the whole import of a dump repairs it. setup.sh and setup.ps1 tell
    // the exit code apart from a refusal, after which nothing changed.
    console.error(error)
    console.error(
      'The restore stopped after the database was replaced in part. Run it again with the same file.',
    )
    process.exitCode = 3
    return
  }
  console.error(error instanceof BackupRefusedError ? error.code : error)
  process.exitCode = 1
})

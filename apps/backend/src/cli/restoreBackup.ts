import path from 'node:path'
import { toDatabaseConnection } from '../services/backup/databaseClient'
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
  const manifest = await restoreBackup({
    connection: toDatabaseConnection(config),
    uploadDir: config.APP_UPLOAD_DIR,
    version: config.APP_VERSION,
    archivePath: path.resolve(archive),
  })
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

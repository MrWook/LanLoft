import path from 'node:path'
import { toDatabaseConnection } from '../services/backup/databaseClient'
import { BackupRefusedError } from '../services/backup/manifest'
import { restoreBackup } from '../services/backup/restoreBackup'
import loadConfig from './loadConfig'

// Usage: node -r esbuild-register src/cli/restoreBackup.ts <backup.tar.gz>
const run = async () => {
  const archive = process.argv[2]
  if (!archive) {
    throw new Error('Usage: restoreBackup <backup.tar.gz>')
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
  if (error instanceof BackupRefusedError) {
    console.error(error.code)
  } else {
    console.error(error)
  }
  process.exitCode = 1
})

import path from 'node:path'
import { createBackup } from '../services/backup/createBackup'
import { toDatabaseConnection } from '../services/backup/databaseClient'
import loadConfig from './loadConfig'

// Usage: node -r esbuild-register src/cli/createBackup.ts <target.tar.gz>
const run = async () => {
  const target = process.argv[2]
  if (!target) {
    console.error('Usage: createBackup <target.tar.gz>')
    process.exitCode = 1
    return
  }
  const config = await loadConfig()
  await createBackup({
    connection: toDatabaseConnection(config),
    uploadDir: config.APP_UPLOAD_DIR,
    version: config.APP_VERSION,
    target: path.resolve(target),
    now: new Date(),
  })
}

run().catch((error: unknown) => {
  console.error(error)
  process.exitCode = 1
})

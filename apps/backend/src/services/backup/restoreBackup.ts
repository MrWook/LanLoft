import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import * as tar from 'tar'
import { importDatabase, type DatabaseConnection } from './databaseClient'
import {
  BackupRefusedError,
  checkManifest,
  type BackupManifest,
} from './manifest'

interface RestoreBackupOptions {
  connection: DatabaseConnection
  uploadDir: string
  version: string
  archivePath: string
}

const exists = async (filePath: string) =>
  fs.promises.access(filePath).then(
    () => true,
    () => false,
  )

const extract = async (archivePath: string, into: string) => {
  try {
    await tar.x({ file: archivePath, cwd: into })
  } catch {
    // A file that is no archive at all is as unusable as one that lacks its parts
    throw new BackupRefusedError('backupInvalid')
  }
}

const readManifest = async (restoreDir: string, version: string) => {
  let raw: unknown
  try {
    raw = JSON.parse(
      await fs.promises.readFile(
        path.join(restoreDir, 'manifest.json'),
        'utf8',
      ),
    )
  } catch {
    throw new BackupRefusedError('backupInvalid')
  }
  return checkManifest(raw, version)
}

export const restoreBackup = async ({
  connection,
  uploadDir,
  version,
  archivePath,
}: RestoreBackupOptions): Promise<BackupManifest> => {
  // The restore folder sits inside the upload dir, so moving its entries into place is a rename on the same volume
  // and a multi-GB backup is not copied twice.
  await fs.promises.mkdir(uploadDir, { recursive: true })
  const restoreName = `.restore-${crypto.randomBytes(6).toString('hex')}`
  const restoreDir = path.join(uploadDir, restoreName)
  await fs.promises.mkdir(restoreDir)
  try {
    await extract(archivePath, restoreDir)
    const manifest = await readManifest(restoreDir, version)
    const sqlPath = path.join(restoreDir, 'lanloft.sql')
    const hasDump = await exists(sqlPath)
    if (!hasDump) {
      throw new BackupRefusedError('backupInvalid')
    }
    await importDatabase(connection, sqlPath)

    // .incoming holds the upload of the running request, so it stays
    const keep = new Set(['.incoming', restoreName])
    const current = await fs.promises.readdir(uploadDir)
    for (const entry of current.filter((name) => !keep.has(name))) {
      await fs.promises.rm(path.join(uploadDir, entry), {
        recursive: true,
        force: true,
      })
    }
    // A backup made before the upload dir existed has no uploads entry, which means no uploads
    const extractedUploads = path.join(restoreDir, 'uploads')
    const hasUploads = await exists(extractedUploads)
    if (hasUploads) {
      for (const entry of await fs.promises.readdir(extractedUploads)) {
        // An archived .incoming never takes the place of the running request's folder
        if (entry === '.incoming') {
          continue
        }
        await fs.promises.rename(
          path.join(extractedUploads, entry),
          path.join(uploadDir, entry),
        )
      }
    }
    return manifest
  } finally {
    await fs.promises.rm(restoreDir, { recursive: true, force: true })
  }
}

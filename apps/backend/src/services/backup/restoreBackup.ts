import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import * as tar from 'tar'
import {
  createSessionEpoch,
  setSessionEpoch,
} from '../../fastify/plugins/authenticate/sessionEpoch'
import {
  DatabaseReplaceError,
  importDatabase,
  type DatabaseConnection,
} from './databaseClient'
import {
  BackupRefusedError,
  checkManifest,
  type BackupManifest,
} from './manifest'
import { isTransientUploadEntry } from './transientUploadEntries'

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

// The restore stopped after it dropped the tables, so the database or the uploads are neither the old ones nor the
// backup's. Running the restore again with the same file repairs it, as it replaces both as a whole.
export class RestoreIncompleteError extends Error {
  constructor(cause: unknown) {
    super(
      `The restore stopped halfway: ${cause instanceof Error ? cause.message : String(cause)}`,
      { cause },
    )
  }
}

// The codes node-tar and zlib give a file that is no archive and a broken or cut off one
const isArchiveError = (error: unknown) => {
  const code = (error as NodeJS.ErrnoException | null)?.code
  return (
    typeof code === 'string' &&
    (code.startsWith('TAR_') || code.startsWith('Z_'))
  )
}

const extract = async (archivePath: string, into: string) => {
  try {
    await tar.x({
      file: archivePath,
      cwd: into,
      // An entry that fails, e.g. on a full disk, throws instead of being skipped with a warning, so a dump cut short
      // is never imported
      strict: true,
      // A backup holds files and folders only. A link could point out of the upload dir, and the static plugin would
      // then serve whatever it points to.
      filter: (_path, entry) =>
        entry.type === 'File' || entry.type === 'Directory',
    })
  } catch (error) {
    // A file that is no archive at all is as unusable as one that lacks its parts; anything else, like a full disk,
    // is no fault of the file and keeps its own message
    if (isArchiveError(error)) {
      throw new BackupRefusedError('backupInvalid')
    }
    throw error
  }
}

const swapUploads = async (uploadDir: string, restoreDir: string) => {
  // .incoming holds the upload of the running request and the restore's own folder is read below, so both stay, and
  // so does the snapshot of a backup the CLI writes in a process of its own, which would lose its files halfway
  const current = await fs.promises.readdir(uploadDir)
  for (const entry of current.filter((name) => !isTransientUploadEntry(name))) {
    await fs.promises.rm(path.join(uploadDir, entry), {
      recursive: true,
      force: true,
    })
  }
  // A backup made before the upload dir existed has no uploads entry, which means no uploads
  const extractedUploads = path.join(restoreDir, 'uploads')
  const hasUploads = await exists(extractedUploads)
  if (!hasUploads) {
    return
  }
  for (const entry of await fs.promises.readdir(extractedUploads)) {
    // An archived .incoming or snapshot never takes the place of a folder that is in use
    if (isTransientUploadEntry(entry)) {
      continue
    }
    await fs.promises.rename(
      path.join(extractedUploads, entry),
      path.join(uploadDir, entry),
    )
  }
}

// A manifest holds a few short fields. One of a crafted archive could be gigabytes, which reading it whole would hold in
// the heap until the process dies, so a larger one is refused before it is read.
export const MANIFEST_MAX_BYTES = 1024 ** 2

const readManifest = async (restoreDir: string, version: string) => {
  const manifestPath = path.join(restoreDir, 'manifest.json')
  let raw: unknown
  try {
    const stats = await fs.promises.stat(manifestPath)
    if (!stats.isFile() || stats.size > MANIFEST_MAX_BYTES) {
      throw new BackupRefusedError('backupInvalid')
    }
    const content = await fs.promises.readFile(manifestPath, 'utf8')
    raw = JSON.parse(content)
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
    // The users, their rights and passwords are the backup's from here on, so no session of before outlives it
    const sessionEpoch = createSessionEpoch()
    try {
      await importDatabase(connection, sqlPath, { sessionEpoch })
    } catch (error) {
      if (error instanceof DatabaseReplaceError) {
        throw new RestoreIncompleteError(error)
      }
      throw error
    }
    setSessionEpoch(sessionEpoch)

    try {
      await swapUploads(uploadDir, restoreDir)
    } catch (error) {
      throw new RestoreIncompleteError(error)
    }
    return manifest
  } finally {
    await fs.promises.rm(restoreDir, { recursive: true, force: true })
  }
}

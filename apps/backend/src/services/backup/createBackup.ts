import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import * as tar from 'tar'
import { dumpDatabase, type DatabaseConnection } from './databaseClient'
import { BACKUP_FORMAT, type BackupManifest } from './manifest'
import {
  BACKUP_SNAPSHOT_PREFIX,
  isTransientUploadEntry,
} from './transientUploadEntries'

interface CreateBackupOptions {
  connection: DatabaseConnection
  uploadDir: string
  version: string
  target: string
  now: Date
}

const errorCodeOf = (error: unknown): unknown =>
  error instanceof Error && 'code' in error ? error.code : undefined

// A volume that refuses hard links gets a copy, which needs the space of the uploads once more but still keeps them
// as the dump saw them.
const LINK_REFUSED_CODES = new Set(['EPERM', 'ENOTSUP', 'EXDEV', 'EMLINK'])

const linkOrCopy = async (source: string, target: string) => {
  try {
    await fs.promises.link(source, target)
  } catch (error) {
    if (!LINK_REFUSED_CODES.has(String(errorCodeOf(error)))) {
      throw error
    }
    await fs.promises.copyFile(source, target)
  }
}

// Mirrors the upload folder with hard links, so the archive holds every file as it was right after the dump: a file
// replaced or removed while tar runs for minutes over GBs of downloads keeps its link here, instead of being missing
// from the archive whose dump points to it, or vanishing mid-read. A file or folder removed while the mirror is
// walked was removed after the dump anyway and is left out, as before.
const snapshotUploads = async (
  sourceDir: string,
  snapshotDir: string,
  isRoot: boolean,
) => {
  let entries: fs.Dirent[]
  try {
    entries = await fs.promises.readdir(sourceDir, { withFileTypes: true })
  } catch (error) {
    if (errorCodeOf(error) === 'ENOENT') {
      return
    }
    throw error
  }
  for (const entry of entries) {
    if (isRoot && isTransientUploadEntry(entry.name)) {
      continue
    }
    const source = path.join(sourceDir, entry.name)
    const target = path.join(snapshotDir, entry.name)
    if (entry.isDirectory()) {
      await fs.promises.mkdir(target)
      await snapshotUploads(source, target, false)
    } else if (entry.isFile()) {
      try {
        await linkOrCopy(source, target)
      } catch (error) {
        if (errorCodeOf(error) !== 'ENOENT') {
          throw error
        }
      }
    }
  }
}

export const createBackup = async ({
  connection,
  uploadDir,
  version,
  target,
  now,
}: CreateBackupOptions) => {
  // The async calls keep the event loop free, which the recursive removal of a large dump would block the longest
  const staging = await fs.promises.mkdtemp(
    path.join(os.tmpdir(), 'lanloft-backup-'),
  )
  let snapshotDir: string | null = null
  try {
    await dumpDatabase(connection, path.join(staging, 'lanloft.sql'))
    const manifest: BackupManifest = {
      format: BACKUP_FORMAT,
      version,
      createdAt: now.toISOString(),
    }
    await fs.promises.writeFile(
      path.join(staging, 'manifest.json'),
      JSON.stringify(manifest, null, 2),
    )
    // The uploads enter the archive through a link to their snapshot, so they are read in place instead of being
    // copied next to the dump. A server that never got an upload has no folder yet, and a dangling link would leave
    // the uploads out of the archive, so it gets an empty one that a restore empties the uploads with.
    const hasUploads = fs.existsSync(uploadDir)
    if (hasUploads) {
      snapshotDir = await fs.promises.mkdtemp(
        path.join(uploadDir, BACKUP_SNAPSHOT_PREFIX),
      )
      await snapshotUploads(uploadDir, snapshotDir, true)
      await fs.promises.symlink(
        path.resolve(snapshotDir),
        path.join(staging, 'uploads'),
      )
    } else {
      await fs.promises.mkdir(path.join(staging, 'uploads'))
    }
    try {
      await tar.c(
        {
          gzip: true,
          file: target,
          cwd: staging,
          follow: true,
        },
        ['manifest.json', 'lanloft.sql', 'uploads'],
      )
    } catch (error) {
      // An unreadable upload stops tar halfway, and the cut archive must not pass for a backup.
      await fs.promises.rm(target, { force: true })
      throw error
    }
  } finally {
    await fs.promises.rm(staging, { recursive: true, force: true })
    if (snapshotDir !== null) {
      await fs.promises.rm(snapshotDir, { recursive: true, force: true })
    }
  }
}

import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import * as tar from 'tar'
import { dumpDatabase, type DatabaseConnection } from './databaseClient'
import { BACKUP_FORMAT, type BackupManifest } from './manifest'

interface CreateBackupOptions {
  connection: DatabaseConnection
  uploadDir: string
  version: string
  target: string
  now: Date
}

// What the upload folder holds only while a request or a restore is under way, never part of a backup.
const isTransient = (entry: string) =>
  entry === 'uploads/.incoming' ||
  entry.startsWith('uploads/.incoming/') ||
  /^uploads\/\.restore-[^/]*(\/|$)/.test(entry)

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
    // The uploads enter the archive through a link, so they are read in place instead of being copied next to the dump.
    await fs.promises.symlink(
      path.resolve(uploadDir),
      path.join(staging, 'uploads'),
    )
    await tar.c(
      {
        gzip: true,
        file: target,
        cwd: staging,
        follow: true,
        filter: (entry) => !isTransient(entry.replace(/^\.\//, '')),
      },
      ['manifest.json', 'lanloft.sql', 'uploads'],
    )
  } finally {
    await fs.promises.rm(staging, { recursive: true, force: true })
  }
}

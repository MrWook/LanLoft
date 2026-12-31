import {
  type DatabaseQuery,
  type StatFs,
  type WalkUploads,
  readDatabaseSize,
  readDiskSpace,
  storageReserve,
  walkUploads,
} from './storageUsage'

// Thrown when a backup would leave less than the reserve free in the folder its archive is written to
export class StorageFullError extends Error {
  constructor(
    readonly needed: number,
    readonly free: number,
  ) {
    super(`The backup needs ${needed} bytes, but only ${free} bytes are free`)
    this.name = 'StorageFullError'
  }
}

export interface AssertBackupFitsOptions {
  uploadDir: string
  // The folder the archive is written to, which is not the uploads: the archive lands next to the uploads' volume only
  // by chance
  archiveDir: string
  query: DatabaseQuery
  statfs?: StatFs
  walk?: WalkUploads
}

// The archive holds the uploads and the dump, so both plus the reserve must fit before anything is written. The
// free space is read fresh, as a cached reading may be a minute old.
export const assertBackupFits = async ({
  uploadDir,
  archiveDir,
  query,
  statfs,
  walk = walkUploads,
}: AssertBackupFitsOptions): Promise<void> => {
  const uploads = await walk(uploadDir)
  const database = await readDatabaseSize(query)
  const disk = await readDiskSpace(archiveDir, statfs)
  const needed = uploads.total + database.total + storageReserve(disk.total)
  if (needed > disk.free) {
    throw new StorageFullError(needed, disk.free)
  }
}

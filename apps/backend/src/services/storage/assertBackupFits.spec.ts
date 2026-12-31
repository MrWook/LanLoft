import { describe, expect, it } from 'vitest'
import { assertBackupFits, StorageFullError } from './assertBackupFits'
import type { StatFs, WalkUploads } from './storageUsage'

const GIB = 1024 ** 3

// A 100 GiB volume, so the reserve is 5 GiB
const diskWithFree =
  (freeBytes: number): StatFs =>
  async () => ({ bsize: 1, blocks: 100 * GIB, bavail: freeBytes })

const walkOf =
  (total: number): WalkUploads =>
  async () => ({ total, largest: [] })

const query = async () => [{ name: 'users', size: GIB }]

const check = (freeBytes: number, uploadsBytes: number) =>
  assertBackupFits({
    uploadDir: '/uploads',
    archiveDir: '/tmp',
    query,
    statfs: diskWithFree(freeBytes),
    walk: walkOf(uploadsBytes),
  })

describe('assertBackupFits', () => {
  it('passes when the uploads, the database and the reserve fit', async () => {
    await expect(check(20 * GIB, 10 * GIB)).resolves.toBeUndefined()
  })

  it('throws with the needed and the free bytes when the backup does not fit', async () => {
    const error = await check(15 * GIB, 10 * GIB).catch((e: unknown) => e)

    expect(error).toBeInstanceOf(StorageFullError)
    expect(error).toMatchObject({ needed: 16 * GIB, free: 15 * GIB })
  })
})

import fs from 'node:fs'
import path from 'node:path'
import type { FastifyInstance } from 'fastify'
import type { MySql2Database } from 'drizzle-orm/mysql2'
import { eq, inArray, like, or, sql } from 'drizzle-orm'
import type { StorageUsage } from '@repo/shared/src/api/admin/settings/storage.schema'
import downloadsTable from '../../db/schema/independent/downloads'
import filesTable from '../../db/schema/independent/files'
import feedbackTable from '../../db/schema/independent/feedback'
import gameInformationTable from '../../db/schema/independent/gameInformation'
import markupContentTable from '../../db/schema/independent/markupContent'
import sponsorsTable from '../../db/schema/independent/sponsors'
import itemsTable from '../../db/schema/orders/items'
import itemGroupsTable from '../../db/schema/orders/itemGroups'
import helpDeskTicketsTable from '../../db/schema/helpDeskTickets'
import FilesRepository from '../../db/repository/Files'
import escapeLike from '../../helper/escapeLike'
import { isTransientUploadEntry } from '../backup/transientUploadEntries'

const GIB = 1024 ** 3
const LARGEST_COUNT = 10
const CACHE_MAX_AGE_MS = 60_000

// The reserve a write must leave free: 1 GiB or 5 percent of the volume, whichever is larger
export const storageReserve = (total: number): number =>
  Math.max(GIB, total * 0.05)

// Low is free space below 10 percent of the volume or below 5 GiB, whichever is larger
export const isStorageLow = (free: number, total: number): boolean =>
  free < Math.max(5 * GIB, total * 0.1)

export interface DiskSpace {
  free: number
  total: number
}

type StatFsResult = Pick<fs.StatsFs, 'bavail' | 'bsize' | 'blocks'>
export type StatFs = (dir: string) => Promise<StatFsResult>

export interface UploadsWalk {
  total: number
  // paths below the uploads folder, with a leading slash like files.filePath
  largest: { path: string; size: number }[]
}
export type WalkUploads = (dir: string) => Promise<UploadsWalk>

export type FileUse = Pick<
  StorageUsage['uploads']['largest'][number],
  'usedBy' | 'link'
>
export type FindFileUses = (
  paths: readonly string[],
) => Promise<ReadonlyMap<string, FileUse>>

// Runs the statement and answers its rows, so the backup command line, which has no fastify, can bring its own client
export type DatabaseQuery = (statement: string) => Promise<readonly unknown[]>

const isMissing = (error: unknown): boolean =>
  error instanceof Error && 'code' in error && error.code === 'ENOENT'

const defaultStatFs: StatFs = (dir) => fs.promises.statfs(dir)

// The folder may not exist yet (a server that never got an upload), so the volume is read from the nearest folder that
// does.
export const readDiskSpace = async (
  dir: string,
  statfs: StatFs = defaultStatFs,
): Promise<DiskSpace> => {
  try {
    const stats = await statfs(dir)
    return {
      free: stats.bavail * stats.bsize,
      total: stats.blocks * stats.bsize,
    }
  } catch (error) {
    const parent = path.dirname(dir)
    if (!isMissing(error) || parent === dir) {
      throw error
    }
    return await readDiskSpace(parent, statfs)
  }
}

const toStoredPath = (uploadDir: string, filePath: string): string =>
  `/${path.relative(uploadDir, filePath).split(path.sep).join('/')}`

// A backup's snapshot holds hard links to the uploads, which would count every file twice
const isTemporaryEntry = (isRoot: boolean, name: string): boolean =>
  isRoot && isTransientUploadEntry(name)

// A missing folder (or one that vanishes while it is walked, like .incoming) counts 0 instead of failing
export const walkUploads: WalkUploads = async (uploadDir) => {
  const largest: UploadsWalk['largest'] = []
  let total = 0
  const pending = [uploadDir]
  for (let dir = pending.pop(); dir !== undefined; dir = pending.pop()) {
    let entries: fs.Dirent[]
    try {
      entries = await fs.promises.readdir(dir, { withFileTypes: true })
    } catch (error) {
      if (isMissing(error)) {
        continue
      }
      throw error
    }
    for (const entry of entries) {
      const entryPath = path.join(dir, entry.name)
      // The folders of a running upload and of a restore are no uploads, and a backup leaves them out as well
      if (isTemporaryEntry(dir === uploadDir, entry.name)) {
        continue
      }
      if (entry.isDirectory()) {
        pending.push(entryPath)
      } else if (entry.isFile()) {
        try {
          const { size } = await fs.promises.stat(entryPath)
          total += size
          largest.push({ path: toStoredPath(uploadDir, entryPath), size })
          if (largest.length > LARGEST_COUNT) {
            largest.sort((a, b) => b.size - a.size)
            largest.pop()
          }
        } catch (error) {
          if (!isMissing(error)) {
            throw error
          }
        }
      }
    }
  }
  largest.sort((a, b) => b.size - a.size)
  return { total, largest }
}

export const DATABASE_SIZE_STATEMENT =
  "SELECT table_name AS name, data_length + index_length AS size FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'"

const toTableSize = (
  row: unknown,
): StorageUsage['database']['largestTables'][number] | null => {
  if (typeof row !== 'object' || row === null) {
    return null
  }
  const name: unknown = 'name' in row ? row.name : undefined
  const size: unknown = 'size' in row ? row.size : undefined
  if (
    typeof name !== 'string' ||
    (typeof size !== 'number' &&
      typeof size !== 'string' &&
      typeof size !== 'bigint')
  ) {
    return null
  }
  return { name, size: Number(size) }
}

export const readDatabaseSize = async (
  query: DatabaseQuery,
): Promise<StorageUsage['database']> => {
  const rows = await query(DATABASE_SIZE_STATEMENT)
  const tables = rows
    .map(toTableSize)
    .filter((table) => table !== null)
    .sort((a, b) => b.size - a.size)
  return {
    total: tables.reduce((sum, table) => sum + table.size, 0),
    largestTables: tables.slice(0, LARGEST_COUNT),
  }
}

export const createDatabaseQuery =
  (db: MySql2Database): DatabaseQuery =>
  async (statement) => {
    const [rows] = await db.execute(sql.raw(statement))
    return Array.isArray(rows) ? rows : []
  }

const UNUSED: FileUse = { usedBy: 'unused', link: null }

const hasRow = async (rows: Promise<readonly unknown[]>): Promise<boolean> =>
  (await rows).length > 0

const findUse = async (
  db: MySql2Database,
  filePath: string,
): Promise<FileUse> => {
  const files = await db
    .select({ id: filesTable.id })
    .from(filesTable)
    .where(eq(filesTable.filePath, filePath))
  const ids = files.map((file) => file.id)
  if (ids.length > 0) {
    const isDownload = await hasRow(
      db
        .select({ id: downloadsTable.id })
        .from(downloadsTable)
        .where(
          or(
            inArray(downloadsTable.fileId, ids),
            inArray(downloadsTable.imageId, ids),
          ),
        )
        .limit(1),
    )
    if (isDownload) {
      return { usedBy: 'download', link: '/general/downloads' }
    }
    const isSponsorLogo = await hasRow(
      db
        .select({ id: sponsorsTable.id })
        .from(sponsorsTable)
        .where(inArray(sponsorsTable.logoId, ids))
        .limit(1),
    )
    if (isSponsorLogo) {
      return { usedBy: 'sponsorLogo', link: '/admin/sponsors' }
    }
    const isItemImage = await hasRow(
      db
        .select({ id: itemsTable.id })
        .from(itemsTable)
        .where(inArray(itemsTable.imageId, ids))
        .limit(1),
    )
    const isGroupImage = await hasRow(
      db
        .select({ id: itemGroupsTable.id })
        .from(itemGroupsTable)
        .where(inArray(itemGroupsTable.imageId, ids))
        .limit(1),
    )
    if (isItemImage || isGroupImage) {
      return { usedBy: 'itemImage', link: '/admin/orders' }
    }
    const isTicketImage = await hasRow(
      db
        .select({ id: helpDeskTicketsTable.id })
        .from(helpDeskTicketsTable)
        .where(inArray(helpDeskTicketsTable.imageFileId, ids))
        .limit(1),
    )
    if (isTicketImage) {
      return { usedBy: 'other', link: '/general/help-desk' }
    }
  }
  // The markup holds the image as text with the url below /public, so it is found by its path
  const isMarkup = await hasRow(
    db
      .select({ id: markupContentTable.id })
      .from(markupContentTable)
      .where(
        like(markupContentTable.content, `%/public${escapeLike(filePath)}%`),
      )
      .limit(1),
  )
  if (isMarkup) {
    return { usedBy: 'markup', link: null }
  }
  // The texts of the games take pasted images like the markup pages do
  const isGameText = await hasRow(
    db
      .select({ id: gameInformationTable.id })
      .from(gameInformationTable)
      .where(
        like(gameInformationTable.content, `%/public${escapeLike(filePath)}%`),
      )
      .limit(1),
  )
  if (isGameText) {
    return { usedBy: 'markup', link: null }
  }
  const isFeedback = await hasRow(
    db
      .select({ id: feedbackTable.id })
      .from(feedbackTable)
      .where(like(feedbackTable.feedback, `%/public${escapeLike(filePath)}%`))
      .limit(1),
  )
  if (isFeedback) {
    return { usedBy: 'feedback', link: '/admin/feedback' }
  }
  // The other texts (a tournament's rules, a poll, a chat message, …) and the images of the screen's panels, the same
  // columns the removal of an image checks, so no file shows as unused that a text or a panel still names
  const isReferenced = await new FilesRepository(db).isReferenced(filePath, ids)
  return isReferenced ? { usedBy: 'markup', link: null } : UNUSED
}

export const createFileUseFinder =
  (db: MySql2Database): FindFileUses =>
  async (paths) => {
    const uses = new Map<string, FileUse>()
    for (const filePath of paths) {
      uses.set(filePath, await findUse(db, filePath))
    }
    return uses
  }

export interface StorageUsageDependencies {
  uploadDir: string
  query: DatabaseQuery
  findUses: FindFileUses
  statfs?: StatFs
  walk?: WalkUploads
}

export const computeStorageUsage = async ({
  uploadDir,
  query,
  findUses,
  statfs = defaultStatFs,
  walk = walkUploads,
}: StorageUsageDependencies): Promise<StorageUsage> => {
  const disk = await readDiskSpace(uploadDir, statfs)
  const uploads = await walk(uploadDir)
  const uses = await findUses(uploads.largest.map((file) => file.path))
  const database = await readDatabaseSize(query)
  return {
    disk,
    uploads: {
      total: uploads.total,
      largest: uploads.largest.map((file) => ({
        name: file.path,
        size: file.size,
        ...(uses.get(file.path) ?? UNUSED),
      })),
    },
    database,
    backupNeeds: uploads.total + database.total,
    isLow: isStorageLow(disk.free, disk.total),
  }
}

export interface ReadStorageUsageOptions {
  now?: () => number
  statfs?: StatFs
  walk?: WalkUploads
}

type CachedUsage =
  | { status: 'reading'; usage: Promise<StorageUsage> }
  | { status: 'read'; usage: StorageUsage; readAt: number }

// Walking the uploads costs, so the admin page and a check right after it share one answer, and requests that arrive
// while a read runs wait for that read instead of starting their own walk.
const cache = new WeakMap<object, CachedUsage>()

export const readStorageUsage = async (
  fastify: Pick<FastifyInstance, 'config' | 'db'>,
  { now = Date.now, statfs, walk }: ReadStorageUsageOptions = {},
): Promise<StorageUsage> => {
  const cached = cache.get(fastify)
  if (cached?.status === 'reading') {
    return await cached.usage
  }
  if (cached !== undefined && now() - cached.readAt < CACHE_MAX_AGE_MS) {
    return cached.usage
  }
  const reading = computeStorageUsage({
    uploadDir: fastify.config.APP_STATIC.uploadPaths.uploadPath,
    query: createDatabaseQuery(fastify.db),
    findUses: createFileUseFinder(fastify.db),
    statfs,
    walk,
  })
  cache.set(fastify, { status: 'reading', usage: reading })
  try {
    const usage = await reading
    cache.set(fastify, { status: 'read', usage, readAt: now() })
    return usage
  } catch (error) {
    // A failed read is no answer to keep, so the next request reads again.
    cache.delete(fastify)
    throw error
  }
}

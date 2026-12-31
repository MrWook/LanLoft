import { createHash } from 'node:crypto'
import { join } from 'node:path'
import {
  DISK_RESERVE_BYTES,
  type AgentWanted,
} from '@repo/shared/src/api/general/downloads/agent/agentWanted.schema'
import { readFreeBytes, type FolderFs } from './folderFs'
import { buildMeta, isMetaOf, readMeta, writeMeta } from './downloadMeta'
import { isPlainName, META_NAME, PART_SUFFIX } from './fileNames'

export interface FetchDownloadDeps {
  fetch: typeof fetch
  fs: FolderFs
  // Hands the SHA-256 of a finished file back, for the ETag of the file server.
  onChecksum?: (sha256: string) => void
  // How many bytes of a body without a known size are written between two looks at the free space.
  spaceCheckIntervalBytes?: number
}

export type FetchOutcome = 'ready' | 'failed' | 'noSpace'

// A body that stalls this long is a dead connection. The whole fetch gets no limit, a big file takes minutes.
const IDLE_TIMEOUT_MS = 30_000

const isSafeName = (name: string): boolean =>
  isPlainName(name) && name !== META_NAME

const partSize = async (
  fs: Pick<FolderFs, 'stat'>,
  path: string,
): Promise<number> => {
  try {
    return (await fs.stat(path)).size
  } catch {
    return 0
  }
}

const hashFile = async (
  fs: Pick<FolderFs, 'readStream'>,
  path: string,
): Promise<string> => {
  const hash = createHash('sha256')
  for await (const chunk of fs.readStream(path)) {
    hash.update(chunk)
  }
  return hash.digest('hex')
}

// Without a Content-Length the size of a body is unknown, so the disk is looked at again after this many bytes.
const SPACE_CHECK_INTERVAL_BYTES = 64 * 1024 * 1024

const readContentLength = (response: Response): number | undefined => {
  const header = response.headers.get('content-length')
  if (header === null) {
    return undefined
  }
  const length = Number(header)
  return Number.isSafeInteger(length) && length >= 0 ? length : undefined
}

const isOutOfSpace = (error: unknown): boolean =>
  error instanceof Error && 'code' in error && error.code === 'ENOSPC'

// Writes to <folder>/<downloadId>/<name>.part and renames it once the checksum matched, so a file that is there is
// whole. Never throws: whatever goes wrong is an outcome, and a part file stays for the next round to resume.
export async function fetchDownload(
  deps: FetchDownloadDeps,
  wanted: AgentWanted,
  folder: string,
  onProgress: (bytes: number) => void,
): Promise<FetchOutcome> {
  const { fs } = deps
  if (!isSafeName(wanted.name)) {
    return 'failed'
  }
  const directory = join(folder, String(wanted.downloadId))
  const finalPath = join(directory, wanted.name)
  const part = `${finalPath}${PART_SUFFIX}`
  const controller = new AbortController()
  let idleTimer: NodeJS.Timeout | undefined
  const restartIdleTimer = () => {
    clearTimeout(idleTimer)
    idleTimer = setTimeout(() => {
      controller.abort()
    }, IDLE_TIMEOUT_MS)
  }
  try {
    await fs.mkdir(directory, { recursive: true })
    let existing = await partSize(fs, part)
    const meta = await readMeta(fs, directory)
    // A part that another source or checksum started is no prefix of what is wanted now.
    if (existing > 0 && (!meta || !isMetaOf(meta, wanted))) {
      await fs.rm(part, { force: true })
      existing = 0
    }
    await writeMeta(fs, directory, buildMeta(wanted, null))
    if (wanted.size !== null) {
      const freeBytes = await readFreeBytes(fs, folder)
      // A part file holds bytes the disk already gave up.
      if (wanted.size - existing + DISK_RESERVE_BYTES > freeBytes) {
        return 'noSpace'
      }
    }
    restartIdleTimer()
    const response = await deps.fetch(wanted.source, {
      headers: existing > 0 ? { Range: `bytes=${existing}-` } : {},
      signal: controller.signal,
    })
    if (response.status === 416) {
      // The part file is no prefix of what the server holds.
      await fs.rm(part, { force: true })
      return 'failed'
    }
    if (!response.ok || !response.body) {
      return 'failed'
    }
    // A server that ignores the range answers 200 with the whole file, which must replace the part, not extend it.
    const isResumed = response.status === 206
    if (!isResumed) {
      existing = 0
    }
    if (wanted.size === null) {
      // The size is only known by the response, whose Content-Length counts the bytes still to come.
      const incoming = readContentLength(response)
      if (incoming !== undefined) {
        const freeBytes = await readFreeBytes(fs, folder)
        if (incoming + DISK_RESERVE_BYTES > freeBytes) {
          await response.body.cancel()
          return 'noSpace'
        }
      }
    }
    const handle = await fs.open(part, isResumed ? 'a' : 'w')
    let total = existing
    let checkedAt = existing
    try {
      const reader = response.body.getReader()
      for (;;) {
        const result = await reader.read()
        // The body's chunks are typed any, a Node stream of bytes only ever yields Uint8Array.
        if (result.done || !(result.value instanceof Uint8Array)) {
          break
        }
        restartIdleTimer()
        await handle.write(result.value)
        total += result.value.byteLength
        onProgress(total)
        if (
          wanted.size === null &&
          total - checkedAt >=
            (deps.spaceCheckIntervalBytes ?? SPACE_CHECK_INTERVAL_BYTES)
        ) {
          checkedAt = total
          const freeBytes = await readFreeBytes(fs, folder)
          if (freeBytes < DISK_RESERVE_BYTES) {
            await reader.cancel()
            return 'noSpace'
          }
        }
      }
    } finally {
      await handle.close()
    }
    if (wanted.size !== null && total !== wanted.size) {
      await fs.rm(part, { force: true })
      return 'failed'
    }
    // A resumed part holds bytes of an earlier round, so the hash is read from the file and not kept while writing.
    const actual = await hashFile(fs, part)
    if (wanted.checksum !== null && actual !== wanted.checksum.toLowerCase()) {
      await fs.rm(part, { force: true })
      return 'failed'
    }
    await fs.rename(part, finalPath)
    await writeMeta(fs, directory, buildMeta(wanted, actual))
    deps.onChecksum?.(actual)
    return 'ready'
  } catch (error) {
    return isOutOfSpace(error) ? 'noSpace' : 'failed'
  } finally {
    clearTimeout(idleTimer)
  }
}

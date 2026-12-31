import { createHash } from 'node:crypto'
import { basename, join } from 'node:path'
import {
  DISK_RESERVE_BYTES,
  type AgentWanted,
} from '@repo/shared/src/api/general/downloads/agent/agentWanted.schema'
import { readFreeBytes, type FolderFs } from './folderFs'
import { PART_SUFFIX } from './scanFolder'

export interface FetchDownloadDeps {
  fetch: typeof fetch
  fs: FolderFs
  // Hands the SHA-256 of a finished file back, for the ETag of the file server.
  onChecksum?: (sha256: string) => void
}

export type FetchOutcome = 'ready' | 'failed' | 'noSpace'

// A body that stalls this long is a dead connection. The whole fetch gets no limit, a big file takes minutes.
const IDLE_TIMEOUT_MS = 30_000

const isSafeName = (name: string): boolean =>
  name !== '' &&
  name !== '.' &&
  name !== '..' &&
  basename(name) === name &&
  !name.includes('\\') &&
  !name.includes('\0')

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
    if (wanted.size !== null) {
      const freeBytes = await readFreeBytes(fs, folder)
      // a part file holds bytes the disk already gave up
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
      // the part file is no prefix of what the server holds
      await fs.rm(part, { force: true })
      return 'failed'
    }
    if (!response.ok || !response.body) {
      return 'failed'
    }
    // a server that ignores the range answers 200 with the whole file, which must replace the part, not extend it
    const isResumed = response.status === 206
    if (!isResumed) {
      existing = 0
    }
    const handle = await fs.open(part, isResumed ? 'a' : 'w')
    let total = existing
    try {
      const reader = response.body.getReader()
      for (;;) {
        const result = await reader.read()
        // the body's chunks are typed any, a Node stream of bytes only ever yields Uint8Array
        if (result.done || !(result.value instanceof Uint8Array)) {
          break
        }
        restartIdleTimer()
        await handle.write(result.value)
        total += result.value.byteLength
        onProgress(total)
      }
    } finally {
      await handle.close()
    }
    if (wanted.size !== null && total !== wanted.size) {
      await fs.rm(part, { force: true })
      return 'failed'
    }
    // a resumed part holds bytes of an earlier round, so the hash is read from the file and not kept while writing
    const actual = await hashFile(fs, part)
    if (wanted.checksum !== null && actual !== wanted.checksum.toLowerCase()) {
      await fs.rm(part, { force: true })
      return 'failed'
    }
    await fs.rename(part, finalPath)
    deps.onChecksum?.(actual)
    return 'ready'
  } catch (error) {
    return isOutOfSpace(error) ? 'noSpace' : 'failed'
  } finally {
    clearTimeout(idleTimer)
  }
}

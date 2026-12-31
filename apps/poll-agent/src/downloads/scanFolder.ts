import { join } from 'node:path'
import { nodeFs, type FolderFs } from './folderFs'

export const PART_SUFFIX = '.part'

export interface FolderScan {
  // download id to the size of its finished file
  ready: Map<number, number>
  // every numeric subfolder, also one that only holds a part file
  downloadIds: number[]
  looseFiles: { name: string; size: number }[]
}

const isDownloadFolder = (name: string): boolean => /^\d+$/.test(name)

// Numeric subfolders are downloads, every other file on the top level is one somebody dropped in by hand.
export async function scanFolder(
  folder: string,
  fs: Pick<FolderFs, 'readdir' | 'stat'> = nodeFs,
): Promise<FolderScan> {
  const scan: FolderScan = { ready: new Map(), downloadIds: [], looseFiles: [] }
  const entries = await fs.readdir(folder, { withFileTypes: true })
  for (const entry of entries) {
    if (entry.isDirectory() && isDownloadFolder(entry.name)) {
      const downloadId = Number(entry.name)
      scan.downloadIds.push(downloadId)
      const files = await fs.readdir(join(folder, entry.name), {
        withFileTypes: true,
      })
      const finished = files.find(
        (file) => file.isFile() && !file.name.endsWith(PART_SUFFIX),
      )
      if (finished) {
        const stats = await fs.stat(join(folder, entry.name, finished.name))
        scan.ready.set(downloadId, stats.size)
      }
    } else if (entry.isFile()) {
      const stats = await fs.stat(join(folder, entry.name))
      scan.looseFiles.push({ name: entry.name, size: stats.size })
    }
  }
  return scan
}

import { join } from 'node:path'
import { nodeFs, type FolderFs } from './folderFs'

export const PART_SUFFIX = '.part'

export interface FolderScan {
  // download id to the files of its folder, part files included
  files: Map<number, { name: string; size: number }[]>
  looseFiles: { name: string; size: number }[]
}

const isDownloadFolder = (name: string): boolean => /^\d+$/.test(name)

// Numeric subfolders are downloads, every other file on the top level is one somebody dropped in by hand.
export async function scanFolder(
  folder: string,
  fs: Pick<FolderFs, 'readdir' | 'stat'> = nodeFs,
): Promise<FolderScan> {
  const scan: FolderScan = { files: new Map(), looseFiles: [] }
  const entries = await fs.readdir(folder, { withFileTypes: true })
  for (const entry of entries) {
    if (entry.isDirectory() && isDownloadFolder(entry.name)) {
      const downloadId = Number(entry.name)
      const files = await fs.readdir(join(folder, entry.name), {
        withFileTypes: true,
      })
      const sizes: { name: string; size: number }[] = []
      for (const file of files) {
        if (file.isFile()) {
          const stats = await fs.stat(join(folder, entry.name, file.name))
          sizes.push({ name: file.name, size: stats.size })
        }
      }
      scan.files.set(downloadId, sizes)
    } else if (entry.isFile()) {
      const stats = await fs.stat(join(folder, entry.name))
      scan.looseFiles.push({ name: entry.name, size: stats.size })
    }
  }
  return scan
}

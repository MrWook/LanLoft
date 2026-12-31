import { join } from 'node:path'
import { readMeta } from './downloadMeta'
import { isLooseName, META_NAME } from './fileNames'
import { nodeFs, type FolderFs } from './folderFs'

export interface FolderScan {
  // Download id to the files of its folder, part files included.
  files: Map<number, { name: string; size: number }[]>
  // The ids whose folder holds the agent's sidecar and the sidecar names no other download, so the agent made it. A
  // numeric folder without one is somebody's, such as last year's maps in a folder 2024 of a share the agent was pointed
  // at, and so is one whose sidecar names another download, as in a folder copied in from elsewhere. A sidecar that
  // can't be read, cut off by a crash or written by an older agent without the id, still counts as the agent's, so
  // the round fetches that download again instead of leaving it failed for good.
  agentFolders: Set<number>
  // The ids whose folder is not the agent's and holds anything, files or folders. The agent neither fetches into one
  // nor cleans it up, so the files somebody put there survive a download that later gets that id.
  foreignFolders: Set<number>
  looseFiles: { name: string; size: number }[]
}

const isDownloadFolder = (name: string): boolean => /^\d+$/.test(name)

// Numeric subfolders are downloads, every other file on the top level is one somebody dropped in by hand, unless the
// file server would refuse it: a dotfile such as .DS_Store, or a half-copied part file.
export async function scanFolder(
  folder: string,
  fs: Pick<FolderFs, 'readdir' | 'stat' | 'readFile'> = nodeFs,
): Promise<FolderScan> {
  const scan: FolderScan = {
    files: new Map(),
    agentFolders: new Set(),
    foreignFolders: new Set(),
    looseFiles: [],
  }
  const entries = await fs.readdir(folder, { withFileTypes: true })
  for (const entry of entries) {
    if (entry.isDirectory() && isDownloadFolder(entry.name)) {
      const downloadId = Number(entry.name)
      const files = await fs.readdir(join(folder, entry.name), {
        withFileTypes: true,
      })
      const sizes: { name: string; size: number }[] = []
      for (const file of files) {
        if (file.isFile() && file.name === META_NAME) {
          const meta = await readMeta(fs, join(folder, entry.name))
          if (meta === undefined || meta.downloadId === downloadId) {
            scan.agentFolders.add(downloadId)
          }
        } else if (file.isFile()) {
          const stats = await fs.stat(join(folder, entry.name, file.name))
          sizes.push({ name: file.name, size: stats.size })
        }
      }
      scan.files.set(downloadId, sizes)
      if (!scan.agentFolders.has(downloadId) && files.length > 0) {
        scan.foreignFolders.add(downloadId)
      }
    } else if (entry.isFile() && isLooseName(entry.name)) {
      const stats = await fs.stat(join(folder, entry.name))
      scan.looseFiles.push({ name: entry.name, size: stats.size })
    }
  }
  return scan
}

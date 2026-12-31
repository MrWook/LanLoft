import { createReadStream } from 'node:fs'
import * as fsPromises from 'node:fs/promises'

// The part of the file system the downloads use, so the specs can swap the free space or a failing write.
export interface FolderFs {
  mkdir: typeof fsPromises.mkdir
  readdir: typeof fsPromises.readdir
  rename: typeof fsPromises.rename
  rm: typeof fsPromises.rm
  stat: typeof fsPromises.stat
  statfs: (path: string) => Promise<{ bavail: number; bsize: number }>
  open: typeof fsPromises.open
  readFile: typeof fsPromises.readFile
  writeFile: typeof fsPromises.writeFile
  readStream: (path: string) => AsyncIterable<Uint8Array>
}

export const nodeFs: FolderFs = {
  mkdir: fsPromises.mkdir,
  readdir: fsPromises.readdir,
  rename: fsPromises.rename,
  rm: fsPromises.rm,
  stat: fsPromises.stat,
  statfs: (path) => fsPromises.statfs(path),
  open: fsPromises.open,
  readFile: fsPromises.readFile,
  writeFile: fsPromises.writeFile,
  readStream: (path) => createReadStream(path),
}

export const readFreeBytes = async (
  fs: Pick<FolderFs, 'statfs'>,
  folder: string,
): Promise<number> => {
  const stats = await fs.statfs(folder)
  return stats.bavail * stats.bsize
}

// Gives the upscaled ETI images (see "ETI game images" in the README) the names of the originals:
// the upscaler renames its output, so the n-th file of the output folder gets the name of the n-th
// file of the input folder. Run with `bun run eti:rename-images` from apps/backend.
import { readdir, rename } from 'fs/promises'
import { join } from 'path'

async function renameByIndex(folderA: string, folderB: string) {
  const filesA = await readdir(folderA)
  const filesB = await readdir(folderB)

  if (filesA.length !== filesB.length) {
    throw new Error("Folders don't have the same number of files")
  }

  // Sort to ensure consistent ordering
  filesA.sort()
  filesB.sort()

  for (let i = 0; i < filesA.length; i += 1) {
    const newName = filesA[i]
    const oldFilePath = join(folderB, filesB[i])
    const newFilePath = join(folderB, newName)

    await rename(oldFilePath, newFilePath)
  }
}

// eslint-disable-next-line @typescript-eslint/no-floating-promises
renameByIndex(
  './src/public/images/eti/etiAssetsInput',
  './src/public/images/eti/etiAssetsOutput',
)

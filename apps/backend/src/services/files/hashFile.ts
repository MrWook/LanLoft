import { createHash } from 'node:crypto'
import { pipeline } from 'node:stream/promises'
import fs from 'node:fs'

// Streams the file through the hash, as a download can be several GiB and must never sit in memory as a whole
const hashFile = async (
  filePath: string,
): Promise<{ size: number; checksum: string }> => {
  const hash = createHash('sha256')
  await pipeline(fs.createReadStream(filePath), hash)
  const { size } = await fs.promises.stat(filePath)
  return { size, checksum: hash.digest('hex') }
}

export default hashFile

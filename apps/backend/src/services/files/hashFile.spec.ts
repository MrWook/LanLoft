import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import hashFile from './hashFile'

describe('hashFile', () => {
  let tempDir: string
  let filePath: string

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lanloft-hash-'))
    filePath = path.join(tempDir, 'abc.txt')
    fs.writeFileSync(filePath, 'abc')
  })

  afterEach(() => {
    vi.restoreAllMocks()
    fs.rmSync(tempDir, { recursive: true, force: true })
  })

  it('should return the size and the sha-256 checksum', async () => {
    await expect(hashFile(filePath)).resolves.toEqual({
      size: 3,
      checksum:
        'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    })
  })

  it('should hash a file larger than one chunk of the read stream', async () => {
    // the read stream hands over 64 KiB at a time, so this file arrives in several chunks
    const content = Buffer.alloc(200 * 1024, 'lanloft')
    const bigFile = path.join(tempDir, 'big.bin')
    fs.writeFileSync(bigFile, content)

    await expect(hashFile(bigFile)).resolves.toEqual({
      size: content.length,
      checksum: createHash('sha256').update(content).digest('hex'),
    })
  })

  it('should reject for a file that does not exist', async () => {
    await expect(hashFile(path.join(tempDir, 'missing.zip'))).rejects.toThrow(
      'ENOENT',
    )
  })

  it('should hash by stream and never read the file as a whole', async () => {
    const readFileSpy = vi.spyOn(fs.promises, 'readFile')

    await hashFile(filePath)

    expect(readFileSpy).not.toHaveBeenCalled()
  })
})

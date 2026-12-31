import { createHash } from 'node:crypto'
import {
  mkdtemp,
  mkdir,
  readFile,
  readdir,
  rm,
  stat,
  writeFile,
} from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fetchDownload } from './fetchDownload'
import { nodeFs, type FolderFs } from './folderFs'

const content = 'hello lan party'
const sha256 = (text: string) => createHash('sha256').update(text).digest('hex')

const wanted = {
  downloadId: 3,
  name: 'game.zip',
  size: content.length,
  checksum: sha256(content),
  source: 'https://lan.example/api/files/game.zip',
}

let folder = ''

beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), 'fetch-'))
})
afterEach(async () => {
  await rm(folder, { recursive: true, force: true })
})

const withFreeBytes = (freeBytes: number): FolderFs => ({
  ...nodeFs,
  statfs: () => Promise.resolve({ bavail: freeBytes, bsize: 1 }),
})

const exists = async (path: string) =>
  stat(path).then(
    () => true,
    () => false,
  )

describe('fetchDownload', () => {
  it('writes to a part file and renames after the checksum matched', async () => {
    const progress = vi.fn()
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response(content, { status: 200 }))

    const outcome = await fetchDownload(
      { fetch: fetchMock, fs: nodeFs },
      wanted,
      folder,
      progress,
    )

    expect(outcome).toBe('ready')
    expect(await readdir(join(folder, '3'))).toEqual(['game.zip'])
    expect(await readFile(join(folder, '3', 'game.zip'), 'utf8')).toBe(content)
    expect(progress).toHaveBeenLastCalledWith(content.length)
  })

  it('resumes a part file with a Range header', async () => {
    await mkdir(join(folder, '3'))
    await writeFile(join(folder, '3', 'game.zip.part'), content.slice(0, 5))
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response(content.slice(5), { status: 206 }))

    const outcome = await fetchDownload(
      { fetch: fetchMock, fs: nodeFs },
      wanted,
      folder,
      vi.fn(),
    )

    expect(outcome).toBe('ready')
    expect(fetchMock).toHaveBeenCalledWith(
      wanted.source,
      expect.objectContaining({ headers: { Range: 'bytes=5-' } }),
    )
    expect(await readFile(join(folder, '3', 'game.zip'), 'utf8')).toBe(content)
  })

  it('starts over when the server ignores the range', async () => {
    await mkdir(join(folder, '3'))
    await writeFile(join(folder, '3', 'game.zip.part'), content.slice(0, 5))
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response(content, { status: 200 }))

    const outcome = await fetchDownload(
      { fetch: fetchMock, fs: nodeFs },
      wanted,
      folder,
      vi.fn(),
    )

    expect(outcome).toBe('ready')
    expect(await readFile(join(folder, '3', 'game.zip'), 'utf8')).toBe(content)
  })

  it('deletes the part file and fails on a checksum mismatch', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response('hello lan Xarty', { status: 200 }))

    const outcome = await fetchDownload(
      { fetch: fetchMock, fs: nodeFs },
      wanted,
      folder,
      vi.fn(),
    )

    expect(outcome).toBe('failed')
    expect(await readdir(join(folder, '3'))).toEqual([])
  })

  it('reports noSpace when size plus the reserve exceeds the free space', async () => {
    const fetchMock = vi.fn<typeof fetch>()

    const outcome = await fetchDownload(
      { fetch: fetchMock, fs: withFreeBytes(1024 ** 3 + content.length - 1) },
      wanted,
      folder,
      vi.fn(),
    )

    expect(outcome).toBe('noSpace')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('fetches when the free space just covers size plus the reserve', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response(content, { status: 200 }))

    const outcome = await fetchDownload(
      { fetch: fetchMock, fs: withFreeBytes(1024 ** 3 + content.length) },
      wanted,
      folder,
      vi.fn(),
    )

    expect(outcome).toBe('ready')
  })

  it('accepts a file without a checksum', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response('anything', { status: 200 }))

    const outcome = await fetchDownload(
      { fetch: fetchMock, fs: nodeFs },
      { ...wanted, size: null, checksum: null },
      folder,
      vi.fn(),
    )

    expect(outcome).toBe('ready')
    expect(await readFile(join(folder, '3', 'game.zip'), 'utf8')).toBe(
      'anything',
    )
  })

  it('fails on an error status and keeps nothing outside the download folder', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response(null, { status: 500 }))

    expect(
      await fetchDownload(
        { fetch: fetchMock, fs: nodeFs },
        wanted,
        folder,
        vi.fn(),
      ),
    ).toBe('failed')
    expect(await exists(join(folder, '3', 'game.zip'))).toBe(false)
  })

  it('refuses a name that leaves the download folder', async () => {
    const fetchMock = vi.fn<typeof fetch>()

    const outcome = await fetchDownload(
      { fetch: fetchMock, fs: nodeFs },
      { ...wanted, name: '../evil.zip' },
      folder,
      vi.fn(),
    )

    expect(outcome).toBe('failed')
    expect(fetchMock).not.toHaveBeenCalled()
  })
})

import { createHash } from 'node:crypto'
import {
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  rename,
  rm,
  writeFile,
} from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AgentWanted } from '@repo/shared/src/api/general/downloads/agent/agentWanted.schema'
import type { AgentConfig } from '../config'
import { buildMeta, writeMeta } from './downloadMeta'
import { nodeFs } from './folderFs'
import { runDownloadRound } from './runDownloadRound'

const content = 'hello lan party'
const sha256 = (text: string) => createHash('sha256').update(text).digest('hex')

let folder = ''
let config: AgentConfig

beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), 'round-'))
  config = {
    url: 'https://lan.example',
    token: 'secret-token',
    poll: false,
    downloads: { folder, port: 8080, publicUrl: 'http://10.0.0.5:8080' },
  }
})
afterEach(async () => {
  await rm(folder, { recursive: true, force: true })
})

const answer = (status: number, body?: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), { status })

const wantedItem = (downloadId: number, name = 'game.zip') => ({
  downloadId,
  name,
  size: content.length,
  checksum: sha256(content),
  source: `https://lan.example/api/files/${name}`,
})

// What each entry of the report names of the wanted download it was made for.
const pickIdentity = ({ downloadId, name, source, checksum }: AgentWanted) => ({
  downloadId,
  name,
  source,
  checksum,
})

// A finished download as an earlier round left it: the file and the sidecar that vouches for it.
const writeReady = async (item: AgentWanted, text = content) => {
  const directory = join(folder, String(item.downloadId))
  await mkdir(directory, { recursive: true })
  await writeFile(join(directory, item.name), text)
  await writeMeta(nodeFs, directory, buildMeta(item, sha256(text)))
}

const deps = (fetchMock: typeof fetch, log = vi.fn()) => ({
  fetch: fetchMock,
  fs: nodeFs,
  log,
  now: () => 0,
})

const reportOf = (fetchMock: ReturnType<typeof vi.fn<typeof fetch>>) => {
  const call = fetchMock.mock.calls.find(
    ([url]) => url === 'https://lan.example/api/general/downloads/agent/report',
  )
  const body = call?.[1]?.body
  return typeof body === 'string' ? (JSON.parse(body) as unknown) : undefined
}

describe('runDownloadRound', () => {
  it('records the checksum of a ready download', async () => {
    await writeReady(wantedItem(1))
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        answer(200, [
          wantedItem(1),
          { ...wantedItem(2, 'b.zip'), size: null, checksum: null },
        ]),
      )
      .mockResolvedValueOnce(new Response('fetched content'))
      .mockResolvedValueOnce(answer(204))
    const checksums = new Map<number, string>()

    await runDownloadRound(config, { ...deps(fetchMock), checksums })

    expect(checksums).toEqual(
      new Map([
        [1, sha256(content)],
        [2, sha256('fetched content')],
      ]),
    )
  })

  it('removes files that are no longer wanted', async () => {
    await writeReady(wantedItem(9, 'old.zip'), 'old')
    await mkdir(join(folder, '10'))
    await writeFile(join(folder, '10', 'half.zip.part'), 'ol')
    await writeMeta(
      nodeFs,
      join(folder, '10'),
      buildMeta(wantedItem(10, 'half.zip'), null),
    )
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(answer(200, []))
      .mockResolvedValueOnce(answer(204))

    await runDownloadRound(config, deps(fetchMock))

    expect(await readdir(folder)).toEqual([])
  })

  it('keeps a numeric folder the agent did not make', async () => {
    await mkdir(join(folder, '2024'))
    await writeFile(join(folder, '2024', 'de_dust2.bsp'), 'maps')
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(answer(200, []))
      .mockResolvedValueOnce(answer(204))

    await runDownloadRound(config, deps(fetchMock))

    expect(await readFile(join(folder, '2024', 'de_dust2.bsp'), 'utf8')).toBe(
      'maps',
    )
  })

  it('keeps loose files', async () => {
    await writeFile(join(folder, 'map.bsp'), 'xyz')
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(answer(200, []))
      .mockResolvedValueOnce(answer(204))

    await runDownloadRound(config, deps(fetchMock))

    expect(await readFile(join(folder, 'map.bsp'), 'utf8')).toBe('xyz')
  })

  it('posts ready, fetching and the loose files', async () => {
    await writeReady(wantedItem(1))
    await writeFile(join(folder, 'map.bsp'), 'xyz')
    // both not ready ones fail, a failure does not end the round
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        answer(200, [
          wantedItem(1),
          wantedItem(2, 'b.zip'),
          wantedItem(3, 'c.zip'),
        ]),
      )
      .mockResolvedValueOnce(answer(200, 'wrong content!!'))
      .mockResolvedValueOnce(answer(200, 'wrong content!!'))
      .mockResolvedValueOnce(answer(204))

    await runDownloadRound(config, deps(fetchMock))

    expect(reportOf(fetchMock)).toEqual({
      roles: ['downloads'],
      publicUrl: 'http://10.0.0.5:8080',
      downloads: [
        {
          ...pickIdentity(wantedItem(1)),
          status: 'ready',
          bytes: content.length,
        },
        { ...pickIdentity(wantedItem(2, 'b.zip')), status: 'failed', bytes: 0 },
        { ...pickIdentity(wantedItem(3, 'c.zip')), status: 'failed', bytes: 0 },
      ],
      looseFiles: [{ name: 'map.bsp', size: 3 }],
      freeBytes: expect.any(Number) as number,
    })
    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      'https://lan.example/api/general/downloads/agent/wanted',
      {
        headers: { Authorization: 'Bearer secret-token' },
        redirect: 'manual',
        signal: expect.any(AbortSignal) as AbortSignal,
      },
    )
  })

  it('names both roles when the poll runs too', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(answer(200, []))
      .mockResolvedValueOnce(answer(204))

    await runDownloadRound({ ...config, poll: true }, deps(fetchMock))

    expect(reportOf(fetchMock)).toMatchObject({ roles: ['poll', 'downloads'] })
  })

  it('never throws on a failed request', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockRejectedValue(new Error('fetch failed'))
    const log = vi.fn()

    await expect(
      runDownloadRound(config, deps(fetchMock, log)),
    ).resolves.toBeUndefined()

    expect(log).toHaveBeenCalledWith(expect.stringContaining('fetch failed'))
  })

  it('logs a 401 as a wrong token', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(answer(401))
    const log = vi.fn()

    await runDownloadRound(config, deps(fetchMock, log))

    expect(log).toHaveBeenCalledWith(expect.stringContaining('token is wrong'))
  })

  it('logs a redirect of the LanLoft with the URL to start the agent with', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(null, {
        status: 301,
        headers: {
          location: 'https://lan.example/api/general/downloads/agent/wanted',
        },
      }),
    )
    const log = vi.fn()

    await runDownloadRound(config, deps(fetchMock, log))

    expect(log).toHaveBeenCalledWith(
      'The LanLoft redirects to https://lan.example, start the agent with that URL',
    )
  })

  it('sends the report without following a redirect', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(answer(200, []))
      .mockResolvedValueOnce(answer(204))

    await runDownloadRound(config, deps(fetchMock))

    expect(fetchMock).toHaveBeenLastCalledWith(
      'https://lan.example/api/general/downloads/agent/report',
      expect.objectContaining({ method: 'POST', redirect: 'manual' }),
    )
  })

  it('replaces the file of a download whose name changed', async () => {
    await writeReady(wantedItem(1, 'old.zip'))
    await writeFile(join(folder, '1', 'old.zip.part'), 'ol')
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(answer(200, [wantedItem(1, 'new.zip')]))
      .mockResolvedValueOnce(new Response(content))
      .mockResolvedValueOnce(answer(204))

    await runDownloadRound(config, deps(fetchMock))

    expect((await readdir(join(folder, '1'))).sort()).toEqual([
      '.meta.json',
      'new.zip',
    ])
    expect(reportOf(fetchMock)).toMatchObject({
      downloads: [{ downloadId: 1, status: 'ready', bytes: content.length }],
    })
  })

  it('a failed file does not block the next one', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        answer(200, [wantedItem(1), wantedItem(2, 'b.zip')]),
      )
      .mockResolvedValueOnce(answer(500))
      .mockResolvedValueOnce(new Response(content))
      .mockResolvedValueOnce(answer(204))

    await runDownloadRound(config, deps(fetchMock))

    expect(reportOf(fetchMock)).toMatchObject({
      downloads: [
        { downloadId: 1, status: 'failed' },
        { downloadId: 2, status: 'ready' },
      ],
    })
  })

  it('keeps the checksum of a ready download without a wanted one across a restart', async () => {
    const item = { ...wantedItem(1), size: null, checksum: null }
    await writeReady(item)
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(answer(200, [item]))
      .mockResolvedValueOnce(answer(204))
    const checksums = new Map<number, string>()

    await runDownloadRound(config, { ...deps(fetchMock), checksums })

    expect(checksums).toEqual(new Map([[1, sha256(content)]]))
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('fetches a file again when the link points to another address', async () => {
    await writeReady({
      ...wantedItem(1),
      source: 'https://old.example/game.zip',
    })
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(answer(200, [wantedItem(1)]))
      .mockResolvedValueOnce(new Response(content))
      .mockResolvedValueOnce(answer(204))

    await runDownloadRound(config, deps(fetchMock))

    expect(fetchMock).toHaveBeenCalledWith(
      wantedItem(1).source,
      expect.anything(),
    )
  })

  it('fetches an upload again that was replaced under the same name and size', async () => {
    const replaced = 'HELLO LAN PARTY'
    await writeReady(wantedItem(1), content)
    const item = { ...wantedItem(1), checksum: sha256(replaced) }
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(answer(200, [item]))
      .mockResolvedValueOnce(new Response(replaced))
      .mockResolvedValueOnce(answer(204))
    const checksums = new Map<number, string>()

    await runDownloadRound(config, { ...deps(fetchMock), checksums })

    expect(await readFile(join(folder, '1', 'game.zip'), 'utf8')).toBe(replaced)
    expect(checksums.get(1)).toBe(sha256(replaced))
  })

  it('neither fetches into nor cleans up a folder made by hand that a download id now names', async () => {
    await mkdir(join(folder, '1'))
    await writeFile(join(folder, '1', 'game.zip'), 'their copy')
    await writeFile(join(folder, '1', 'notes.txt'), 'keep me')
    const log = vi.fn()
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(answer(200, [wantedItem(1)]))
      .mockResolvedValueOnce(answer(204))
    const checksums = new Map([[1, 'stale']])

    await runDownloadRound(config, { ...deps(fetchMock, log), checksums })

    expect((await readdir(join(folder, '1'))).sort()).toEqual([
      'game.zip',
      'notes.txt',
    ])
    expect(await readFile(join(folder, '1', 'game.zip'), 'utf8')).toBe(
      'their copy',
    )
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(checksums).toEqual(new Map())
    expect(log).toHaveBeenCalledWith(
      'Skipped download 1, its folder holds files the agent did not put there',
    )
    expect(reportOf(fetchMock)).toMatchObject({
      downloads: [
        { ...pickIdentity(wantedItem(1)), status: 'failed', bytes: 0 },
      ],
    })
  })

  it('counts a folder whose sidecar names another download as made by hand', async () => {
    await writeReady(wantedItem(2))
    await rename(join(folder, '2'), join(folder, '1'))
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(answer(200, [wantedItem(3)]))
      .mockResolvedValueOnce(new Response(content))
      .mockResolvedValueOnce(answer(204))

    await runDownloadRound(config, deps(fetchMock))

    // Download 1 is not wanted, but the folder is not the agent's, so it stays.
    expect((await readdir(join(folder, '1'))).sort()).toEqual([
      '.meta.json',
      'game.zip',
    ])
  })

  it('fetches a download again whose sidecar an older agent wrote without the id', async () => {
    const item = wantedItem(1)
    await writeReady(item)
    const oldMeta = Object.fromEntries(
      Object.entries(buildMeta(item, sha256(content))).filter(
        ([key]) => key !== 'downloadId',
      ),
    )
    await writeFile(join(folder, '1', '.meta.json'), JSON.stringify(oldMeta))
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(answer(200, [item]))
      .mockResolvedValueOnce(new Response(content))
      .mockResolvedValueOnce(answer(204))

    await runDownloadRound(config, deps(fetchMock))

    expect(fetchMock).toHaveBeenCalledTimes(3)
    expect(await readFile(join(folder, '1', 'game.zip'), 'utf8')).toBe(content)
    expect(reportOf(fetchMock)).toMatchObject({
      downloads: [{ downloadId: 1, status: 'ready' }],
    })
  })

  it('fetches into an empty folder without a sidecar', async () => {
    await mkdir(join(folder, '1'))
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(answer(200, [wantedItem(1)]))
      .mockResolvedValueOnce(new Response(content))
      .mockResolvedValueOnce(answer(204))

    await runDownloadRound(config, deps(fetchMock))

    expect(await readFile(join(folder, '1', 'game.zip'), 'utf8')).toBe(content)
    expect(reportOf(fetchMock)).toMatchObject({
      downloads: [{ downloadId: 1, status: 'ready' }],
    })
  })
})

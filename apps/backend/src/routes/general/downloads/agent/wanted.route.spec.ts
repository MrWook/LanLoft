import { afterEach, describe, expect, it, vi } from 'vitest'
import DownloadsRepository from '../../../../db/repository/Downloads'
import SettingsRepository from '../../../../db/repository/Settings'
import setupFastify from '../../../../../tests/setup/setupFastify'
import wantedRoute from './wanted.route'

const TOKEN = 'x'.repeat(32)

const download = (
  id: number,
  overrides: Partial<
    Awaited<ReturnType<DownloadsRepository['findAll']>>[number]
  >,
) => ({
  id,
  name: `Download ${id}`,
  description: null,
  fileId: null,
  imageId: 1,
  url: null,
  size: null,
  checksum: null,
  fetchCount: 0,
  agentFileName: null,
  agentFileSize: null,
  categoryId: null,
  categoryName: null,
  categoryPosition: null,
  gameName: null,
  isMustHave: false,
  filename: null,
  imageName: 'image.png',
  filePath: null,
  imagePath: '/images/image.png',
  ...overrides,
})

describe('GET /general/downloads/agent/wanted', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  const setupApp = async (
    downloads: Awaited<ReturnType<DownloadsRepository['findAll']>>,
  ) => {
    vi.spyOn(SettingsRepository.prototype, 'findValue').mockResolvedValue(TOKEN)
    vi.spyOn(DownloadsRepository.prototype, 'findAll').mockResolvedValue(
      downloads,
    )
    const app = await setupFastify()
    app.register(wantedRoute, { prefix: '/agent' })
    return app
  }

  const get = (app: Awaited<ReturnType<typeof setupApp>>, token = TOKEN) =>
    app.inject({
      method: 'GET',
      url: '/agent/wanted',
      headers: { authorization: `Bearer ${token}`, host: 'lan.test' },
    })

  it('should refuse a wrong token with 401 agentTokenInvalid', async () => {
    const app = await setupApp([])

    const response = await get(app, 'y'.repeat(32))

    expect(response.statusCode).toBe(401)
    expect(response.json<{ code: string }>().code).toBe('agentTokenInvalid')
  })

  it('should list uploads and http links with their checksum', async () => {
    const checksum = 'a'.repeat(64)
    const app = await setupApp([
      download(1, {
        fileId: 5,
        filename: 'my game.zip',
        filePath: '/files/my game.zip',
        size: 42,
        checksum,
      }),
      download(2, { url: 'https://example.com/a.iso', size: null }),
    ])

    const response = await get(app)

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual([
      {
        downloadId: 1,
        name: 'my game.zip',
        size: 42,
        checksum,
        source: 'http://lan.test/api/files/my%20game.zip',
      },
      {
        downloadId: 2,
        name: 'a.iso',
        size: null,
        checksum: null,
        source: 'https://example.com/a.iso',
      },
    ])
  })

  it('should name a link by a plain file name even when its address has none', async () => {
    const app = await setupApp([
      download(1, { name: 'Maps/Pack.part', url: 'https://example.com/dl/' }),
    ])

    const response = await get(app)

    expect(
      response.json<{ name: string }[]>().map((item) => item.name),
    ).toEqual(['Maps_Pack'])
  })

  it('should never want a download of the agent itself', async () => {
    const app = await setupApp([
      download(1, {
        agentFileName: 'extra.iso',
        agentFileSize: 99,
        url: 'https://example.com/a.iso',
      }),
      download(2, { agentFileName: 'other.iso', agentFileSize: 5 }),
    ])

    const response = await get(app)

    expect(response.json()).toEqual([])
  })

  it('should leave out steam and share links', async () => {
    const app = await setupApp([
      download(1, { url: 'steam://install/730' }),
      download(2, { url: 'file://server/share/game.iso' }),
      download(3, { url: '\\\\server\\share\\game.iso' }),
    ])

    const response = await get(app)

    expect(response.json()).toEqual([])
  })
})

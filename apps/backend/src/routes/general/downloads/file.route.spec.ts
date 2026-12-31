import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import pluginStatic from '@fastify/static'
import DownloadsRepository from '../../../db/repository/Downloads'
import setupFastify from '../../../../tests/setup/setupFastify'
import registerRateLimit from '../../../../tests/setup/registerRateLimit'
import createTestConfig from '../../../../tests/setup/createTestConfig'
import createFilePlugin from '../../../fastify/plugins/createFile'
import { routeConfigsOf } from '../../../../tests/tournament/routeHarness'
import createUploadHeaders from '../../../fastify/plugins/uploadHeaders'
import fileRoute from './file.route'

const fileDownload = {
  id: 3,
  name: 'Cool Game',
  description: null,
  fileId: 11,
  imageId: 12,
  url: null,
  size: 9,
  checksum: 'a'.repeat(64),
  fetchCount: 0,
  agentFileName: null,
  agentFileSize: null,
  categoryId: null,
  categoryName: null,
  categoryPosition: null,
  gameName: null,
  isMustHave: false,
  filename: 'game.zip',
  imageName: 'cover.png',
  filePath: '/files/game.zip',
  imagePath: '/images/cover.png',
}

describe('GET /general/downloads/:id/file', () => {
  let publicPath: string

  beforeEach(() => {
    publicPath = fs.mkdtempSync(path.join(os.tmpdir(), 'lanloft-'))
    fs.mkdirSync(path.join(publicPath, 'files'))
    fs.writeFileSync(path.join(publicPath, 'files', 'game.zip'), 'zip-bytes')
  })

  afterEach(() => {
    fs.rmSync(publicPath, { recursive: true, force: true })
  })

  const setupApp = async () => {
    const app = await setupFastify()
    app.decorate('config', createTestConfig({ uploadPath: publicPath }))
    await app.register(createFilePlugin)
    // with the setHeaders of src/fastify/plugins/index.ts, which runs after the route set its header
    await app.register(pluginStatic, {
      root: publicPath,
      serve: false,
      setHeaders: createUploadHeaders({
        uploadPath: publicPath,
        imagesPath: path.join(publicPath, 'images'),
      }),
    })
    await registerRateLimit(app)
    app.register(fileRoute, { prefix: '/general/downloads' })
    await app.ready()
    return app
  }

  const mockDownload = (
    download: Awaited<ReturnType<DownloadsRepository['findById']>>,
  ) => {
    vi.spyOn(DownloadsRepository.prototype, 'findById').mockResolvedValue(
      download,
    )
    return vi
      .spyOn(DownloadsRepository.prototype, 'countFetch')
      .mockResolvedValue()
  }

  it('is public and limited', async () => {
    const routes = await routeConfigsOf(fileRoute)

    expect(routes.filter(({ method }) => method === 'GET')).toEqual([
      {
        method: 'GET',
        config: {
          name: 'downloadsFile',
          isPermissionNeeded: false,
          rateLimit: {
            max: 300,
            timeWindow: '1 minute',
            allowList: expect.any(Function) as unknown,
          },
        },
      },
    ])
  })

  it('serves the file and counts', async () => {
    const countMock = mockDownload(fileDownload)
    const app = await setupApp()

    const response = await app.inject({
      method: 'GET',
      url: '/general/downloads/3/file',
    })

    expect(response.statusCode).toBe(200)
    expect(response.body).toBe('zip-bytes')
    expect(response.headers['content-disposition']).toBe(
      `attachment; filename="game.zip"; filename*=UTF-8''game.zip`,
    )
    expect(countMock).toHaveBeenCalledExactlyOnceWith(3)
  })

  it('names a file with other characters in both forms of the header', async () => {
    mockDownload({ ...fileDownload, filename: 'Spiel "Größe".zip' })
    const app = await setupApp()

    const response = await app.inject({
      method: 'GET',
      url: '/general/downloads/3/file',
    })

    expect(response.headers['content-disposition']).toBe(
      `attachment; filename="Spiel _Gr__e_.zip"; filename*=UTF-8''Spiel%20%22Gr%C3%B6%C3%9Fe%22.zip`,
    )
  })

  it('counts a range from 0 once and later ranges not', async () => {
    const countMock = mockDownload(fileDownload)
    const app = await setupApp()

    const ranges = ['bytes=0-', 'bytes=3-5', 'bytes=6-']
    const responses = []
    for (const range of ranges) {
      responses.push(
        await app.inject({
          method: 'GET',
          url: '/general/downloads/3/file',
          headers: { range },
        }),
      )
    }

    expect(responses.map(({ statusCode }) => statusCode)).toEqual([
      206, 206, 206,
    ])
    expect(responses.map(({ body }) => body)).toEqual([
      'zip-bytes',
      '-by',
      'tes',
    ])
    expect(countMock).toHaveBeenCalledExactlyOnceWith(3)
  })

  it('counts nothing for HEAD', async () => {
    const countMock = mockDownload(fileDownload)
    const app = await setupApp()

    const response = await app.inject({
      method: 'HEAD',
      url: '/general/downloads/3/file',
    })

    expect(response.statusCode).toBe(200)
    expect(countMock).not.toHaveBeenCalled()
  })

  it('counts nothing when the file is missing', async () => {
    fs.rmSync(path.join(publicPath, 'files', 'game.zip'))
    const countMock = mockDownload(fileDownload)
    const app = await setupApp()

    const response = await app.inject({
      method: 'GET',
      url: '/general/downloads/3/file',
    })

    expect(response.statusCode).toBe(404)
    expect(countMock).not.toHaveBeenCalled()
  })

  it('answers 404 for an unknown download', async () => {
    const countMock = mockDownload(null)
    const app = await setupApp()

    const response = await app.inject({
      method: 'GET',
      url: '/general/downloads/99/file',
    })

    expect(response.statusCode).toBe(404)
    expect(countMock).not.toHaveBeenCalled()
  })

  it('answers 404 for a link download', async () => {
    const countMock = mockDownload({
      ...fileDownload,
      fileId: null,
      filename: null,
      filePath: null,
      url: 'https://example.com/game.zip',
    })
    const app = await setupApp()

    const response = await app.inject({
      method: 'GET',
      url: '/general/downloads/3/file',
    })

    expect(response.statusCode).toBe(404)
    expect(countMock).not.toHaveBeenCalled()
  })

  it('answers 429 after 300 counted requests', async () => {
    mockDownload(fileDownload)
    const app = await setupApp()

    for (let i = 0; i < 300; i++) {
      const response = await app.inject({
        method: 'GET',
        url: '/general/downloads/3/file',
      })
      expect(response.statusCode).toBe(200)
    }
    const refused = await app.inject({
      method: 'GET',
      url: '/general/downloads/3/file',
    })

    expect(refused.statusCode).toBe(429)
  })

  it('does not spend the budget on uncounted requests', async () => {
    const countMock = mockDownload(fileDownload)
    const app = await setupApp()

    for (let i = 0; i < 300; i++) {
      const response = await app.inject({
        method: 'GET',
        url: '/general/downloads/3/file',
        headers: { range: 'bytes=4-' },
      })
      expect(response.statusCode).toBe(206)
    }
    for (let i = 0; i < 300; i++) {
      const response = await app.inject({
        method: 'HEAD',
        url: '/general/downloads/3/file',
      })
      expect(response.statusCode).toBe(200)
    }
    const counted = await app.inject({
      method: 'GET',
      url: '/general/downloads/3/file',
    })

    expect(counted.statusCode).toBe(200)
    expect(countMock).toHaveBeenCalledTimes(1)
  })
})

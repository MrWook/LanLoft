import { describe, expect, it, vi } from 'vitest'
import DownloadsRepository from '../../../db/repository/Downloads'
import setupFastify from '../../../../tests/setup/setupFastify'
import registerRateLimit from '../../../../tests/setup/registerRateLimit'
import { routeConfigsOf } from '../../../../tests/tournament/routeHarness'
import goRoute from './go.route'

const linkDownload = (url: string | null) => ({
  id: 4,
  name: 'Cool Game',
  description: null,
  fileId: null,
  imageId: 12,
  url,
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
  imageName: 'cover.png',
  filePath: null,
  imagePath: '/images/cover.png',
})

const setupApp = async (url: string | null) => {
  vi.spyOn(DownloadsRepository.prototype, 'findById').mockResolvedValue(
    linkDownload(url),
  )
  const countMock = vi
    .spyOn(DownloadsRepository.prototype, 'countFetch')
    .mockResolvedValue()
  const app = await setupFastify()
  await registerRateLimit(app)
  app.register(goRoute, { prefix: '/general/downloads' })
  await app.ready()
  return { app, countMock }
}

const go = async (app: Awaited<ReturnType<typeof setupApp>>['app']) =>
  await app.inject({ method: 'GET', url: '/general/downloads/4/go' })

describe('GET /general/downloads/:id/go', () => {
  it('is public and limited', async () => {
    const routes = await routeConfigsOf(goRoute)

    expect(routes.filter(({ method }) => method === 'GET')).toEqual([
      {
        method: 'GET',
        config: {
          name: 'downloadsGo',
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

  it('redirects an https link and counts', async () => {
    const { app, countMock } = await setupApp('https://example.com/game.zip')

    const response = await go(app)

    expect(response.statusCode).toBe(302)
    expect(response.headers.location).toBe('https://example.com/game.zip')
    expect(response.headers['cache-control']).toBe('no-store')
    expect(countMock).toHaveBeenCalledExactlyOnceWith(4)
  })

  it('redirects a steam link', async () => {
    const { app, countMock } = await setupApp('steam://install/730')

    const response = await go(app)

    expect(response.statusCode).toBe(302)
    expect(response.headers.location).toBe('steam://install/730')
    expect(countMock).toHaveBeenCalledExactlyOnceWith(4)
  })

  it('refuses a file:// link with 404', async () => {
    const { app, countMock } = await setupApp('file:///etc/passwd')

    const response = await go(app)

    expect(response.statusCode).toBe(404)
    expect(response.headers.location).toBeUndefined()
    expect(countMock).not.toHaveBeenCalled()
  })

  it('refuses a javascript link with 404', async () => {
    const { app, countMock } = await setupApp('javascript:alert(1)')

    const response = await go(app)

    expect(response.statusCode).toBe(404)
    expect(response.headers.location).toBeUndefined()
    expect(countMock).not.toHaveBeenCalled()
  })

  it('refuses a download that is an upload with 404', async () => {
    const { app, countMock } = await setupApp(null)

    const response = await go(app)

    expect(response.statusCode).toBe(404)
    expect(countMock).not.toHaveBeenCalled()
  })

  it('counts nothing for a HEAD request and spares the budget', async () => {
    const { app, countMock } = await setupApp('https://example.com/game.zip')

    for (let i = 0; i < 300; i++) {
      const response = await app.inject({
        method: 'HEAD',
        url: '/general/downloads/4/go',
      })
      expect(response.statusCode).toBe(302)
    }
    const counted = await go(app)

    expect(counted.statusCode).toBe(302)
    expect(countMock).toHaveBeenCalledTimes(1)
  })

  it('answers 429 after 300 counted requests', async () => {
    const { app, countMock } = await setupApp('https://example.com/game.zip')

    for (let i = 0; i < 300; i++) {
      expect((await go(app)).statusCode).toBe(302)
    }
    const refused = await go(app)

    expect(refused.statusCode).toBe(429)
    expect(refused.headers.location).toBeUndefined()
    expect(countMock).toHaveBeenCalledTimes(300)
  })
})

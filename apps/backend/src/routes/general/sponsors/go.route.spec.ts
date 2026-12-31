import { afterEach, describe, expect, it, vi } from 'vitest'
import SponsorsRepository from '../../../db/repository/Sponsors'
import SponsorClicksRepository from '../../../db/repository/SponsorClicks'
import setupFastify from '../../../../tests/setup/setupFastify'
import registerRateLimit from '../../../../tests/setup/registerRateLimit'
import { routeConfigsOf } from '../../../../tests/tournament/routeHarness'
import goRoute from './go.route'

const setupApp = async () => {
  const app = await setupFastify()
  await registerRateLimit(app)
  app.register(goRoute, { prefix: '/api/general/sponsors' })
  await app.ready()
  return app
}

const go = async (
  app: Awaited<ReturnType<typeof setupApp>>,
  { id = 1, ip = '10.0.0.1' } = {},
) =>
  await app.inject({
    method: 'GET',
    url: `/api/general/sponsors/${id}/go`,
    remoteAddress: ip,
  })

describe('GET /api/general/sponsors/:id/go', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('is public and limited', async () => {
    const routes = await routeConfigsOf(goRoute)

    expect(routes.filter(({ method }) => method === 'GET')).toEqual([
      {
        method: 'GET',
        config: {
          name: 'sponsorsGo',
          isPermissionNeeded: false,
          rateLimit: { max: 30, timeWindow: '1 minute' },
        },
      },
    ])
  })

  it('counts and redirects with 302', async () => {
    vi.spyOn(SponsorsRepository.prototype, 'findLink').mockResolvedValue(
      'https://acme.example/shop',
    )
    const countMock = vi
      .spyOn(SponsorClicksRepository.prototype, 'count')
      .mockResolvedValue(true)
    const app = await setupApp()

    const response = await go(app, { id: 4 })

    expect(response.statusCode).toBe(302)
    expect(response.headers.location).toBe('https://acme.example/shop')
    expect(response.headers['cache-control']).toBe('no-store')
    expect(countMock).toHaveBeenCalledExactlyOnceWith(4)
  })

  it('does not count a repeat within a minute', async () => {
    vi.spyOn(SponsorsRepository.prototype, 'findLink').mockResolvedValue(
      'https://acme.example',
    )
    const countMock = vi
      .spyOn(SponsorClicksRepository.prototype, 'count')
      .mockResolvedValue(true)
    const app = await setupApp()

    const first = await go(app)
    const repeat = await go(app)
    const otherIp = await go(app, { ip: '10.0.0.2' })
    const otherSponsor = await go(app, { id: 2 })

    for (const response of [first, repeat, otherIp, otherSponsor]) {
      expect(response.statusCode).toBe(302)
    }
    // the repeat redirects without counting; another IP and another sponsor count on their own
    expect(countMock.mock.calls).toEqual([[1], [1], [2]])
  })

  it('counts the same IP again after a minute', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-11-20T12:00:00.000Z'))
    vi.spyOn(SponsorsRepository.prototype, 'findLink').mockResolvedValue(
      'https://acme.example',
    )
    const countMock = vi
      .spyOn(SponsorClicksRepository.prototype, 'count')
      .mockResolvedValue(true)
    const app = await setupApp()

    await go(app)
    vi.setSystemTime(new Date('2026-11-20T12:00:59.000Z'))
    await go(app)
    vi.setSystemTime(new Date('2026-11-20T12:01:00.000Z'))
    await go(app)

    expect(countMock).toHaveBeenCalledTimes(2)
  })

  it('answers 404 for an unknown sponsor', async () => {
    vi.spyOn(SponsorsRepository.prototype, 'findLink').mockResolvedValue(
      undefined,
    )
    const countMock = vi
      .spyOn(SponsorClicksRepository.prototype, 'count')
      .mockResolvedValue(true)
    const app = await setupApp()

    const response = await go(app, { id: 99 })

    expect(response.statusCode).toBe(404)
    expect(countMock).not.toHaveBeenCalled()
  })

  it('answers 404 for a sponsor without a link', async () => {
    vi.spyOn(SponsorsRepository.prototype, 'findLink').mockResolvedValue(null)
    const countMock = vi
      .spyOn(SponsorClicksRepository.prototype, 'count')
      .mockResolvedValue(true)
    const app = await setupApp()

    const response = await go(app)

    expect(response.statusCode).toBe(404)
    expect(response.headers.location).toBeUndefined()
    expect(countMock).not.toHaveBeenCalled()
  })

  it.each(['javascript:alert(1)', 'data:text/html,hi', 'ftp://acme.example'])(
    'answers 404 for a link that is not http: %s',
    async (link) => {
      vi.spyOn(SponsorsRepository.prototype, 'findLink').mockResolvedValue(link)
      const countMock = vi
        .spyOn(SponsorClicksRepository.prototype, 'count')
        .mockResolvedValue(true)
      const app = await setupApp()

      const response = await go(app)

      expect(response.statusCode).toBe(404)
      expect(response.headers.location).toBeUndefined()
      expect(countMock).not.toHaveBeenCalled()
    },
  )

  it('redirects to the encoded link when it holds characters above U+00FF', async () => {
    vi.spyOn(SponsorsRepository.prototype, 'findLink').mockResolvedValue(
      'https://acme.example/日本語',
    )
    vi.spyOn(SponsorClicksRepository.prototype, 'count').mockResolvedValue(true)
    const app = await setupApp()

    const response = await go(app)

    expect(response.statusCode).toBe(302)
    expect(response.headers.location).toBe(
      'https://acme.example/%E6%97%A5%E6%9C%AC%E8%AA%9E',
    )
  })

  it('does not block the next click when the count fails', async () => {
    vi.spyOn(SponsorsRepository.prototype, 'findLink').mockResolvedValue(
      'https://acme.example',
    )
    const countMock = vi
      .spyOn(SponsorClicksRepository.prototype, 'count')
      .mockRejectedValueOnce(new Error('database down'))
      .mockResolvedValue(true)
    const app = await setupApp()

    const failed = await go(app)
    const retry = await go(app)

    expect(failed.statusCode).toBe(500)
    expect(retry.statusCode).toBe(302)
    expect(countMock).toHaveBeenCalledTimes(2)
  })

  it('still redirects when the sponsor is deleted before the count, and counts the next click', async () => {
    vi.spyOn(SponsorsRepository.prototype, 'findLink').mockResolvedValue(
      'https://acme.example',
    )
    const countMock = vi
      .spyOn(SponsorClicksRepository.prototype, 'count')
      .mockResolvedValueOnce(false)
      .mockResolvedValue(true)
    const app = await setupApp()

    const uncounted = await go(app)
    const next = await go(app)

    expect(uncounted.statusCode).toBe(302)
    expect(uncounted.headers.location).toBe('https://acme.example/')
    expect(next.statusCode).toBe(302)
    expect(countMock).toHaveBeenCalledTimes(2)
  })

  it('answers 429 beyond the limit', async () => {
    vi.spyOn(SponsorsRepository.prototype, 'findLink').mockResolvedValue(
      'https://acme.example',
    )
    vi.spyOn(SponsorClicksRepository.prototype, 'count').mockResolvedValue(true)
    const app = await setupApp()

    for (let i = 0; i < 30; i++) {
      expect((await go(app)).statusCode).toBe(302)
    }
    const refused = await go(app)
    const otherIp = await go(app, { ip: '10.0.0.2' })

    expect(refused.statusCode).toBe(429)
    expect(refused.headers.location).toBeUndefined()
    expect(otherIp.statusCode).toBe(302)
  })
})

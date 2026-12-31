import { describe, expect, it, vi } from 'vitest'
import PushSubscriptionsRepository from '../../db/repository/PushSubscriptions'
import setupFastify from '../../../tests/setup/setupFastify'
import pushSubscribeRoute from './pushSubscribe.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

// Stands in for the jwtVerify of the authentication hook, which sets request.user
const setupApp = async ({ isLoggedIn = true } = {}) => {
  const app = await setupFastify()
  app.addHook('onRequest', async (request) => {
    request.user = isLoggedIn
      ? {
          userId: 5,
          username: 'user1',
          permissionGroupId: 2,
          isSuper: false,
          exp: new Date(),
        }
      : null
  })
  app.register(pushSubscribeRoute)
  await app.ready()
  return app
}

const payload = {
  endpoint: 'https://fcm.googleapis.com/fcm/send/a',
  keys: { p256dh: 'key', auth: 'auth' },
}

describe('POST /profile/push', () => {
  it('should store the subscription of the caller', async () => {
    const upsertMock = vi
      .spyOn(PushSubscriptionsRepository.prototype, 'upsert')
      .mockResolvedValue(true)
    const app = await setupApp()

    const response = await app.inject({ method: 'POST', url: '/push', payload })

    expect(response.statusCode).toBe(200)
    expect(upsertMock).toHaveBeenCalledWith(
      5,
      {
        endpoint: 'https://fcm.googleapis.com/fcm/send/a',
        p256dh: 'key',
        auth: 'auth',
      },
      expect.any(Date),
    )
  })

  it('should answer userNotFound when the caller was deleted meanwhile', async () => {
    vi.spyOn(PushSubscriptionsRepository.prototype, 'upsert').mockResolvedValue(
      false,
    )
    const app = await setupApp()

    const response = await app.inject({ method: 'POST', url: '/push', payload })

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe('userNotFound')
  })

  it('should answer 401 without a login', async () => {
    const upsertMock = vi
      .spyOn(PushSubscriptionsRepository.prototype, 'upsert')
      .mockResolvedValue(true)
    const app = await setupApp({ isLoggedIn: false })

    const response = await app.inject({ method: 'POST', url: '/push', payload })

    expect(response.statusCode).toBe(401)
    expect(upsertMock).not.toHaveBeenCalled()
  })

  it.each([
    'https://updates.push.services.mozilla.com/wpush/v2/a',
    'https://web.push.apple.com/a',
    'https://wns2-par02p.notify.windows.com/w/?token=a',
  ])('should take the endpoint %s of a push service', async (endpoint) => {
    const upsertMock = vi
      .spyOn(PushSubscriptionsRepository.prototype, 'upsert')
      .mockResolvedValue(true)
    const app = await setupApp()

    const response = await app.inject({
      method: 'POST',
      url: '/push',
      payload: { ...payload, endpoint },
    })

    expect(response.statusCode).toBe(200)
    expect(upsertMock).toHaveBeenCalled()
  })

  it.each([
    'http://10.0.0.1:22/x',
    'ftp://x',
    'https://192.168.1.1/x',
    'https://intranet.local/x',
    'https://fcm.googleapis.com.evil.example/x',
    'https://fcm.googleapis.com:8443/x',
  ])(
    'should refuse the endpoint %s, as the server would call it',
    async (endpoint) => {
      const upsertMock = vi
        .spyOn(PushSubscriptionsRepository.prototype, 'upsert')
        .mockResolvedValue(true)
      const app = await setupApp()

      const response = await app.inject({
        method: 'POST',
        url: '/push',
        payload: { ...payload, endpoint },
      })

      expect(response.statusCode).toBe(400)
      expect(upsertMock).not.toHaveBeenCalled()
    },
  )

  it.each([
    [
      'an endpoint over 512 characters',
      { endpoint: `https://fcm.googleapis.com/${'a'.repeat(500)}` },
    ],
    ['an empty key', { keys: { p256dh: '', auth: 'secret' } }],
  ])('should refuse %s', async (_name, change) => {
    const upsertMock = vi
      .spyOn(PushSubscriptionsRepository.prototype, 'upsert')
      .mockResolvedValue(true)
    const app = await setupApp()

    const response = await app.inject({
      method: 'POST',
      url: '/push',
      payload: { ...payload, ...change },
    })

    expect(response.statusCode).toBe(400)
    expect(upsertMock).not.toHaveBeenCalled()
  })
})

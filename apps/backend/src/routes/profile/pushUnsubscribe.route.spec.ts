import { describe, expect, it, vi } from 'vitest'
import PushSubscriptionsRepository from '../../db/repository/PushSubscriptions'
import setupFastify from '../../../tests/setup/setupFastify'
import pushUnsubscribeRoute from './pushUnsubscribe.route'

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
  app.register(pushUnsubscribeRoute)
  await app.ready()
  return app
}

describe('DELETE /profile/push', () => {
  it('should remove only the own subscription of the caller', async () => {
    const removeMock = vi
      .spyOn(PushSubscriptionsRepository.prototype, 'removeByEndpoint')
      .mockResolvedValue()
    const app = await setupApp()

    const response = await app.inject({
      method: 'DELETE',
      url: '/push',
      payload: { endpoint: 'https://push/a' },
    })

    expect(response.statusCode).toBe(200)
    expect(removeMock).toHaveBeenCalledWith('https://push/a', 5)
  })

  it('should answer 401 without a login', async () => {
    const removeMock = vi
      .spyOn(PushSubscriptionsRepository.prototype, 'removeByEndpoint')
      .mockResolvedValue()
    const app = await setupApp({ isLoggedIn: false })

    const response = await app.inject({
      method: 'DELETE',
      url: '/push',
      payload: { endpoint: 'https://push/a' },
    })

    expect(response.statusCode).toBe(401)
    expect(removeMock).not.toHaveBeenCalled()
  })

  it('should refuse an empty endpoint', async () => {
    const removeMock = vi
      .spyOn(PushSubscriptionsRepository.prototype, 'removeByEndpoint')
      .mockResolvedValue()
    const app = await setupApp()

    const response = await app.inject({
      method: 'DELETE',
      url: '/push',
      payload: { endpoint: '' },
    })

    expect(response.statusCode).toBe(400)
    expect(removeMock).not.toHaveBeenCalled()
  })
})

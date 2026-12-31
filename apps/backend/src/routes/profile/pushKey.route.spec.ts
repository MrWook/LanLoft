import { describe, expect, it } from 'vitest'
import setupFastify from '../../../tests/setup/setupFastify'
import createTestConfig from '../../../tests/setup/createTestConfig'
import pushKeyRoute from './pushKey.route'

const setupApp = async (config = createTestConfig()) => {
  const app = await setupFastify()
  app.decorate('config', config)
  app.register(pushKeyRoute)
  await app.ready()
  return app
}

describe('GET /profile/push', () => {
  it('should answer null while push is not configured', async () => {
    const app = await setupApp()

    const response = await app.inject({ method: 'GET', url: '/push' })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ publicKey: null })
  })

  it('should answer null while a key is missing', async () => {
    const app = await setupApp({
      ...createTestConfig(),
      APP_VAPID_PUBLIC_KEY: 'public',
    })

    const response = await app.inject({ method: 'GET', url: '/push' })

    expect(response.json()).toEqual({ publicKey: null })
  })

  it('should answer the public key once all keys are set', async () => {
    const app = await setupApp({
      ...createTestConfig(),
      APP_VAPID_PUBLIC_KEY: 'public',
      APP_VAPID_PRIVATE_KEY: 'private',
      APP_VAPID_SUBJECT: 'mailto:orga@example.com',
    })

    const response = await app.inject({ method: 'GET', url: '/push' })

    expect(response.json()).toEqual({ publicKey: 'public' })
  })
})

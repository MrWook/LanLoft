import { describe, expect, it, vi } from 'vitest'
import { generateVAPIDKeys } from 'web-push'
import setupFastify from '../../../tests/setup/setupFastify'
import createTestConfig from '../../../tests/setup/createTestConfig'
import type { Config } from '../../fastify/plugins/env'
import pluginLiveUpdates from '../../fastify/plugins/liveUpdates'
import pluginNotifications from '../../fastify/plugins/notifications'
import pushKeyRoute from './pushKey.route'

// The pair the first start generated, which the repository would read from the database.
const stored = vi.hoisted(() => ({ publicKey: '', privateKey: '' }))
vi.mock('../../db/repository/ServerSecrets', () => ({
  default: class {
    findOrCreate = vi.fn(async () => JSON.stringify(stored))
  },
}))

// The real notifications plugin, so the route answers what the plugin made of the keys
const setupApp = async (overrides: Partial<Config> = {}) => {
  const app = await setupFastify({ hasNotifier: false })
  app.decorate('config', { ...createTestConfig(), ...overrides })
  await app.register(pluginLiveUpdates)
  await app.register(pluginNotifications)
  app.register(pushKeyRoute)
  await app.ready()
  return app
}

const validKeys = () => {
  const { publicKey, privateKey } = generateVAPIDKeys()
  return {
    APP_VAPID_PUBLIC_KEY: publicKey,
    APP_VAPID_PRIVATE_KEY: privateKey,
    APP_VAPID_SUBJECT: 'mailto:orga@example.com',
  }
}

Object.assign(stored, generateVAPIDKeys())

describe('GET /profile/push', () => {
  it('should answer the stored public key while push is not configured', async () => {
    const app = await setupApp()

    const response = await app.inject({ method: 'GET', url: '/push' })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ publicKey: stored.publicKey })
  })

  it('should answer the stored public key while an env key is missing', async () => {
    const app = await setupApp({
      APP_VAPID_PUBLIC_KEY: validKeys().APP_VAPID_PUBLIC_KEY,
    })

    const response = await app.inject({ method: 'GET', url: '/push' })

    expect(response.json()).toEqual({ publicKey: stored.publicKey })
  })

  it('should answer the public key once all keys are set', async () => {
    const keys = validKeys()
    const app = await setupApp(keys)

    const response = await app.inject({ method: 'GET', url: '/push' })

    expect(response.json()).toEqual({ publicKey: keys.APP_VAPID_PUBLIC_KEY })
  })

  it('should answer null when the keys are malformed, since the plugin turned push off', async () => {
    const app = await setupApp({
      APP_VAPID_PUBLIC_KEY: 'public',
      APP_VAPID_PRIVATE_KEY: 'private',
      APP_VAPID_SUBJECT: 'mailto:orga@example.com',
    })

    const response = await app.inject({ method: 'GET', url: '/push' })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ publicKey: null })
  })
})

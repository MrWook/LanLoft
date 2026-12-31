import { beforeEach, describe, expect, it, vi } from 'vitest'
import { setVapidDetails } from 'web-push'
import setupFastify from '../../../tests/setup/setupFastify'
import createTestConfig from '../../../tests/setup/createTestConfig'
import Notifier from '../../services/notifications/Notifier'
import WebPushSender from '../../services/notifications/WebPushSender'
import type { Config } from './env'
import pluginLiveUpdates from './liveUpdates'
import pluginNotifications from './notifications'

vi.mock('web-push', async (importOriginal) => ({
  ...(await importOriginal<typeof import('web-push')>()),
  setVapidDetails: vi.fn(),
}))

// The pair the first start generated, which the repository would read from the database.
const stored = { publicKey: 'storedPublic', privateKey: 'storedPrivate' }
const findOrCreate = vi.fn(async () => JSON.stringify(stored))
vi.mock('../../db/repository/ServerSecrets', () => ({
  default: class {
    findOrCreate = findOrCreate
  },
}))

const keys = {
  APP_VAPID_PUBLIC_KEY: 'public',
  APP_VAPID_PRIVATE_KEY: 'private',
  APP_VAPID_SUBJECT: 'mailto:orga@example.com',
}

const setupApp = async (overrides: Partial<Config> = {}) => {
  const app = await setupFastify({ hasNotifier: false })
  app.decorate('config', { ...createTestConfig(), ...overrides })
  await app.register(pluginLiveUpdates)
  await app.register(pluginNotifications)
  await app.ready()
  return app
}

// The sender is private to the notifier, so the test reads it from there.
const pushOf = (notifier: Notifier) =>
  (notifier as unknown as { dependencies: { push: unknown } }).dependencies.push

describe('notifications plugin', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('should decorate the notifier', async () => {
    const app = await setupApp()

    expect(app.notifier).toBeInstanceOf(Notifier)
  })

  it('should set the VAPID details and give the notifier a sender with all keys', async () => {
    const app = await setupApp(keys)

    expect(setVapidDetails).toHaveBeenCalledWith(
      'mailto:orga@example.com',
      'public',
      'private',
    )
    expect(pushOf(app.notifier)).toBeInstanceOf(WebPushSender)
    expect(app.pushPublicKey).toBe('public')
  })

  it.each(Object.keys(keys))(
    'should fall back to the stored keys without %s',
    async (missing) => {
      const app = await setupApp({ ...keys, [missing]: '' })

      expect(setVapidDetails).toHaveBeenCalledWith(
        missing === 'APP_VAPID_SUBJECT'
          ? 'https://github.com/MrWook/LanLoft'
          : 'mailto:orga@example.com',
        'storedPublic',
        'storedPrivate',
      )
      expect(pushOf(app.notifier)).toBeInstanceOf(WebPushSender)
      expect(app.pushPublicKey).toBe('storedPublic')
    },
  )

  it('should use the stored keys without any env key', async () => {
    const app = await setupApp()

    expect(app.pushPublicKey).toBe('storedPublic')
  })

  it('should start with push off when the VAPID keys are malformed', async () => {
    vi.mocked(setVapidDetails).mockImplementationOnce(() => {
      throw new Error('Vapid public key must be a URL safe Base 64')
    })

    const app = await setupApp(keys)

    expect(pushOf(app.notifier)).toBeNull()
    expect(app.pushPublicKey).toBeNull()
  })

  it('should start with push off when the stored keys are no JSON', async () => {
    findOrCreate.mockResolvedValueOnce('{broken')

    const app = await setupApp()

    expect(setVapidDetails).not.toHaveBeenCalled()
    expect(pushOf(app.notifier)).toBeNull()
    expect(app.pushPublicKey).toBeNull()
  })
})

import { describe, expect, it } from 'vitest'
import setupFastify from '../../../../tests/setup/setupFastify'
import createTestConfig from '../../../../tests/setup/createTestConfig'
import versionRoute from './version.route'

const setupApp = async (current: string, latest: string | null) => {
  const app = await setupFastify()
  app.decorate('config', { ...createTestConfig(), APP_VERSION: current })
  app.decorate('latestRelease', { find: async () => latest } as never)
  app.register(versionRoute)
  return app
}

describe('GET /admin/settings/version', () => {
  it('should tell about a newer release', async () => {
    const app = await setupApp('1.4.0', '1.5.0')

    const response = await app.inject({ method: 'GET', url: '/version' })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({
      current: '1.4.0',
      latest: '1.5.0',
      isUpdateAvailable: true,
      releaseUrl: 'https://github.com/MrWook/LanLoft/releases/tag/v1.5.0',
    })
  })

  it('should answer no update and no url without a known release', async () => {
    const app = await setupApp('1.4.0', null)

    const response = await app.inject({ method: 'GET', url: '/version' })

    expect(response.json()).toEqual({
      current: '1.4.0',
      latest: null,
      isUpdateAvailable: false,
      releaseUrl: null,
    })
  })

  it('should answer no update for a development build', async () => {
    const app = await setupApp('dev', '1.5.0')

    const response = await app.inject({ method: 'GET', url: '/version' })

    expect(response.json()).toMatchObject({
      current: 'dev',
      isUpdateAvailable: false,
    })
  })
})

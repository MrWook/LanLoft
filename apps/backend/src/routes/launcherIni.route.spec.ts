import { describe, expect, it, vi } from 'vitest'
import LauncherSettingsRepository from '../db/repository/LauncherSettings'
import setupFastify from '../../tests/setup/setupFastify'
import { routeConfigsOf } from '../../tests/tournament/routeHarness'
import launcherIniRoute from './launcherIni.route'

const requestIni = async () => {
  vi.spyOn(LauncherSettingsRepository.prototype, 'findAll').mockResolvedValue([
    { key: 'lan_id', value: 'mlp' },
    { key: 'motd', value: '' },
  ])
  const app = await setupFastify()
  app.register(launcherIniRoute, { prefix: '/api' })
  return await app.inject({ method: 'GET', url: '/api/launcher.ini' })
}

describe('GET /launcher.ini', () => {
  it('answers the entries as key { value } lines in order', async () => {
    const response = await requestIni()

    expect(response.statusCode).toBe(200)
    expect(response.body).toBe('lan_id { mlp }\nmotd {  }\n')
  })

  it('answers plain text that is not cached', async () => {
    const response = await requestIni()

    expect(response.headers['content-type']).toBe('text/plain; charset=utf-8')
    expect(response.headers['cache-control']).toBe('no-store')
  })

  it('answers without a session', async () => {
    const configs = await routeConfigsOf(launcherIniRoute)

    expect(configs.length).toBeGreaterThan(0)
    for (const { config } of configs) {
      expect(config).toEqual({ name: 'launcherIni', isPermissionNeeded: false })
    }

    const response = await requestIni()

    expect(response.statusCode).toBe(200)
  })
})

import { describe, expect, it, vi } from 'vitest'
import LauncherSettingsRepository from '../../../db/repository/LauncherSettings'
import setupFastify from '../../../../tests/setup/setupFastify'
import { routeConfigsOf } from '../../../../tests/tournament/routeHarness'
import listRoute from './list.route'

describe('GET /admin/launcher-settings', () => {
  it('should need the list permission and publish no topic', async () => {
    expect(await routeConfigsOf(listRoute)).toEqual([
      {
        method: 'GET',
        config: { name: 'launcherSettingsList', isPermissionNeeded: true },
      },
      {
        method: 'HEAD',
        config: { name: 'launcherSettingsList', isPermissionNeeded: true },
      },
    ])
  })

  it('lists the settings in order', async () => {
    const settings = [
      { key: 'lan_title', value: 'Party' },
      { key: 'my_key', value: 'x' },
    ]
    vi.spyOn(LauncherSettingsRepository.prototype, 'findAll').mockResolvedValue(
      settings,
    )
    const app = await setupFastify()
    app.register(listRoute, { prefix: '/admin/launcher-settings' })

    const response = await app.inject({
      method: 'GET',
      url: '/admin/launcher-settings',
    })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual(settings)
  })
})

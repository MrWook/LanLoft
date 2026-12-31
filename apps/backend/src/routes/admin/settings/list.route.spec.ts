import { describe, expect, it, vi } from 'vitest'
import SettingsRepository from '../../../db/repository/Settings'
import MenuRepository from '../../../db/repository/Menu'
import setupFastify from '../../../../tests/setup/setupFastify'
import listSettingsRoute from './list.route'

describe('GET /admin/settings/list', () => {
  it('should return settings and menu successfully', async () => {
    const mockSettings = [
      { name: 'site_name', value: 'LanLoft' },
      { name: 'registration_enabled', value: 'true' },
    ]
    const mockMenu = [
      { titleKey: 'home', isActive: true },
      { titleKey: 'rules', isActive: true },
    ]

    const findAllSettingsMock = vi
      .spyOn(SettingsRepository.prototype, 'findAll')
      .mockResolvedValue(mockSettings)
    const findActiveMenuMock = vi
      .spyOn(MenuRepository.prototype, 'findActiveEntries')
      .mockResolvedValue(mockMenu as any)

    const app = await setupFastify()
    app.register(listSettingsRoute, { prefix: '/list' })
    const response = await app.inject({
      method: 'GET',
      url: '/list',
    })

    expect(response.statusCode).toBe(200)
    const payload = response.json()
    expect(payload.settings).toEqual({
      site_name: 'LanLoft',
      registration_enabled: 'true',
    })
    expect(payload.menu).toEqual(['home', 'rules'])
    expect(findAllSettingsMock).toHaveBeenCalledTimes(1)
    expect(findActiveMenuMock).toHaveBeenCalledTimes(1)
  })

  it('should handle repository errors appropriately', async () => {
    vi.spyOn(SettingsRepository.prototype, 'findAll').mockRejectedValue(
      new Error('Database error'),
    )

    const app = await setupFastify()
    app.register(listSettingsRoute, { prefix: '/list' })
    const response = await app.inject({
      method: 'GET',
      url: '/list',
    })

    expect(response.statusCode).toBe(500)
  })
})

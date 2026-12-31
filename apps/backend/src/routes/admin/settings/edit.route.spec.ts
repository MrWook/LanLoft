import { describe, expect, it, vi } from 'vitest'
import SettingsRepository from '../../../db/repository/Settings'
import MenuRepository from '../../../db/repository/Menu'
import setupFastify from '../../../../tests/setup/setupFastify'
import editSettingsRoute from './edit.route'

describe('PUT /admin/settings/edit', () => {
  it('should update settings and menu successfully', async () => {
    const updateSettingMock = vi
      .spyOn(SettingsRepository.prototype, 'update')
      .mockResolvedValue(undefined)
    const findAllMenuMock = vi
      .spyOn(MenuRepository.prototype, 'findAll')
      .mockResolvedValue([{ id: 1, titleKey: 'home', isActive: true }])
    const activateMenuMock = vi
      .spyOn(MenuRepository.prototype, 'activateEntry')
      .mockResolvedValue(undefined)

    const app = await setupFastify()
    app.register(editSettingsRoute, { prefix: '/edit' })
    const response = await app.inject({
      method: 'PUT',
      url: '/edit',
      payload: {
        settings: { site_name: 'New Name' },
        menu: [1],
      },
    })

    expect(response.statusCode).toBe(200)
    expect(updateSettingMock).toHaveBeenCalledWith('site_name', 'New Name')
    expect(activateMenuMock).toHaveBeenCalledWith(1)
  })
})

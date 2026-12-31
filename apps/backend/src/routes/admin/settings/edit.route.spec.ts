import { describe, expect, it, vi } from 'vitest'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { ErrorCodes } from '../../../fastify/errors/customErrors'
import SettingsRepository from '../../../db/repository/Settings'
import MenuRepository from '../../../db/repository/Menu'
import setupFastify from '../../../../tests/setup/setupFastify'
import { routeConfigsOf } from '../../../../tests/tournament/routeHarness'
import editSettingsRoute from './edit.route'

describe('PUT /admin/settings/edit', () => {
  it('should need a permission and publish the settings topic', async () => {
    expect(await routeConfigsOf(editSettingsRoute)).toEqual([
      {
        method: 'PUT',
        config: {
          name: 'settingsEdit',
          isPermissionNeeded: true,
          liveUpdateTopics: [LiveUpdateTopic.SETTINGS],
        },
      },
    ])
  })

  it('should update settings and menu successfully', async () => {
    const updateSettingMock = vi
      .spyOn(SettingsRepository.prototype, 'update')
      .mockResolvedValue(undefined)
    vi.spyOn(MenuRepository.prototype, 'findAll').mockResolvedValue([
      { id: 1, titleKey: 'home', isActive: false },
    ])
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

  it('should deactivate every menu entry that is not sent', async () => {
    vi.spyOn(MenuRepository.prototype, 'findAll').mockResolvedValue([
      { id: 1, titleKey: 'general', isActive: true },
      { id: 2, titleKey: 'rules', isActive: true },
      { id: 3, titleKey: 'gaming', isActive: false },
    ])
    const activateMenuMock = vi
      .spyOn(MenuRepository.prototype, 'activateEntry')
      .mockResolvedValue(undefined)
    const deactivateMenuMock = vi
      .spyOn(MenuRepository.prototype, 'deactivateEntry')
      .mockResolvedValue(undefined)
    const updateSettingMock = vi.spyOn(SettingsRepository.prototype, 'update')

    const app = await setupFastify()
    app.register(editSettingsRoute, { prefix: '/edit' })
    const response = await app.inject({
      method: 'PUT',
      url: '/edit',
      payload: { settings: {}, menu: [3] },
    })

    expect(response.statusCode).toBe(200)
    expect(activateMenuMock).toHaveBeenCalledExactlyOnceWith(3)
    expect(deactivateMenuMock).toHaveBeenCalledTimes(2)
    expect(deactivateMenuMock).toHaveBeenCalledWith(1)
    expect(deactivateMenuMock).toHaveBeenCalledWith(2)
    expect(updateSettingMock).not.toHaveBeenCalled()
  })

  it.each(['Europe/Berlin', 'America/New_York', 'UTC'])(
    'should save the time zone %s',
    async (timeZone) => {
      const updateSettingMock = vi
        .spyOn(SettingsRepository.prototype, 'update')
        .mockResolvedValue(undefined)
      vi.spyOn(MenuRepository.prototype, 'findAll').mockResolvedValue([])

      const app = await setupFastify()
      app.register(editSettingsRoute, { prefix: '/edit' })
      const response = await app.inject({
        method: 'PUT',
        url: '/edit',
        payload: { settings: { timeZone }, menu: [] },
      })

      expect(response.statusCode).toBe(200)
      expect(updateSettingMock).toHaveBeenCalledExactlyOnceWith(
        'timeZone',
        timeZone,
      )
    },
  )

  it.each(['Europe/Atlantis', 'CET+1', ''])(
    'should save nothing with the unknown time zone "%s"',
    async (timeZone) => {
      const updateSettingMock = vi.spyOn(SettingsRepository.prototype, 'update')
      const findMenuMock = vi.spyOn(MenuRepository.prototype, 'findAll')

      const app = await setupFastify()
      app.register(editSettingsRoute, { prefix: '/edit' })
      const response = await app.inject({
        method: 'PUT',
        url: '/edit',
        payload: { settings: { name: 'LanLoft', timeZone }, menu: [1] },
      })

      expect(response.statusCode).toBe(400)
      expect(response.json().code).toBe(ErrorCodes.settingsTimeZoneInvalid)
      expect(updateSettingMock).not.toHaveBeenCalled()
      expect(findMenuMock).not.toHaveBeenCalled()
    },
  )
})

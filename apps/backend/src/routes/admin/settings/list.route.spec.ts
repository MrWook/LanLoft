import { describe, expect, it, vi } from 'vitest'
import SettingsRepository from '../../../db/repository/Settings'
import MenuRepository from '../../../db/repository/Menu'
import UsersRepository from '../../../db/repository/Users'
import setupFastify from '../../../../tests/setup/setupFastify'
import createTestConfig from '../../../../tests/setup/createTestConfig'
import registerJwt from '../../../../tests/setup/registerJwt'
import { sessionCookies } from '../../../../tests/parties/partiesApp'
import listSettingsRoute from './list.route'
import type { ListSettingsPayloadSchema } from '@repo/shared/src/api/admin/settings/listSettings.schema'

const setupApp = async () => {
  const app = await setupFastify()
  app.decorate('config', createTestConfig())
  await registerJwt(app)
  app.register(listSettingsRoute, { prefix: '/list' })
  await app.ready()
  return app
}

const mockSettings = (secret = true) =>
  vi
    .spyOn(SettingsRepository.prototype, 'findAll')
    .mockResolvedValue([
      { name: 'name', value: 'LanLoft' },
      { name: 'selfRegistration', value: 'true' },
      ...(secret ? [{ name: 'streamKey', value: 'secret' }] : []),
    ])

describe('GET /admin/settings/list', () => {
  it('should return the public settings and the menu to a guest', async () => {
    const findAllSettingsMock = mockSettings()
    const findActiveMenuMock = vi
      .spyOn(MenuRepository.prototype, 'findActiveEntries')
      .mockResolvedValue([
        { id: 1, titleKey: 'home', isActive: true },
        { id: 2, titleKey: 'rules', isActive: true },
      ])

    const app = await setupApp()
    const response = await app.inject({ method: 'GET', url: '/list' })

    expect(response.statusCode).toBe(200)
    const payload = response.json<ListSettingsPayloadSchema>()
    expect(payload.settings).toEqual({
      name: 'LanLoft',
      selfRegistration: 'true',
    })
    expect(payload.menu).toEqual(['home', 'rules'])
    expect(findAllSettingsMock).toHaveBeenCalledTimes(1)
    expect(findActiveMenuMock).toHaveBeenCalledTimes(1)
  })

  it('should return the default order of the home sections to a guest', async () => {
    vi.spyOn(SettingsRepository.prototype, 'findAll').mockResolvedValue([
      { name: 'homeSections', value: '["faq","rules"]' },
    ])
    vi.spyOn(MenuRepository.prototype, 'findActiveEntries').mockResolvedValue(
      [],
    )

    const app = await setupApp()
    const response = await app.inject({ method: 'GET', url: '/list' })

    expect(response.json<ListSettingsPayloadSchema>().settings).toEqual({
      homeSections: '["faq","rules"]',
    })
  })

  it('should keep a setting that is not public from a user without the settings permission', async () => {
    mockSettings()
    vi.spyOn(MenuRepository.prototype, 'findActiveEntries').mockResolvedValue(
      [],
    )

    const app = await setupApp()
    const response = await app.inject({
      method: 'GET',
      url: '/list',
      cookies: sessionCookies(app, 'attendee', 'settingsEdit'),
    })

    expect(response.statusCode).toBe(200)
    expect(
      response.json<ListSettingsPayloadSchema>().settings,
    ).not.toHaveProperty('streamKey')
  })

  it('should return every setting to whoever may edit them', async () => {
    mockSettings()
    vi.spyOn(MenuRepository.prototype, 'findActiveEntries').mockResolvedValue(
      [],
    )

    const app = await setupApp()
    const response = await app.inject({
      method: 'GET',
      url: '/list',
      cookies: sessionCookies(app, 'admin', 'settingsEdit'),
    })

    expect(response.statusCode).toBe(200)
    expect(response.json<ListSettingsPayloadSchema>().settings).toEqual({
      name: 'LanLoft',
      selfRegistration: 'true',
      streamKey: 'secret',
    })
  })

  it('should not read the session while every setting is public', async () => {
    mockSettings(false)
    vi.spyOn(MenuRepository.prototype, 'findActiveEntries').mockResolvedValue(
      [],
    )

    const app = await setupApp()
    const cookies = sessionCookies(app, 'admin', 'settingsEdit')
    const findSessionMock = vi.spyOn(UsersRepository.prototype, 'findSession')
    const response = await app.inject({ method: 'GET', url: '/list', cookies })

    expect(response.statusCode).toBe(200)
    expect(findSessionMock).not.toHaveBeenCalled()
  })

  it('should handle repository errors appropriately', async () => {
    vi.spyOn(SettingsRepository.prototype, 'findAll').mockRejectedValue(
      new Error('Database error'),
    )

    const app = await setupApp()
    const response = await app.inject({ method: 'GET', url: '/list' })

    expect(response.statusCode).toBe(500)
  })
})

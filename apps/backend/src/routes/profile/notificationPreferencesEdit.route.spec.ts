import { QuietHoursMode } from '@repo/shared/src/api/notificationAreas'
import { describe, expect, it, vi } from 'vitest'
import NotificationPreferencesRepository from '../../db/repository/NotificationPreferences'
import SettingsRepository from '../../db/repository/Settings'
import setupFastify from '../../../tests/setup/setupFastify'

import route from './notificationPreferencesEdit.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

// Stands in for the jwtVerify of the authentication hook, which sets request.user
const setupApp = async () => {
  const app = await setupFastify()
  app.addHook('onRequest', async (request) => {
    request.user = {
      userId: 5,
      username: 'user1',
      permissionGroupId: 2,
      isSuper: false,
      exp: new Date(),
    }
  })
  app.register(route)
  await app.ready()
  return app
}

const stored = {
  mutedAreas: [],
  quietHoursMode: QuietHoursMode.DEFAULT,
  quietHoursStart: null,
  quietHoursEnd: null,
  doNotDisturbUntil: null,
}

const mockRepositories = () => {
  const saveMock = vi
    .spyOn(NotificationPreferencesRepository.prototype, 'save')
    .mockResolvedValue(true)
  vi.spyOn(
    NotificationPreferencesRepository.prototype,
    'findByUserIds',
  ).mockResolvedValue(new Map([[5, stored]]))
  vi.spyOn(SettingsRepository.prototype, 'findValue').mockResolvedValue('01:00')
  return saveMock
}

describe('PUT /profile/notifications', () => {
  it('should store the custom hours and the muted areas', async () => {
    const saveMock = mockRepositories()
    const app = await setupApp()

    const response = await app.inject({
      method: 'PUT',
      url: '/notifications',
      payload: {
        mutedAreas: ['orders', 'seating'],
        quietHours: { mode: 'custom', start: '23:00', end: '07:00' },
      },
    })

    expect(response.statusCode).toBe(200)
    expect(saveMock).toHaveBeenCalledWith(5, {
      mutedAreas: ['orders', 'seating'],
      quietHoursMode: 'custom',
      quietHoursStart: '23:00',
      quietHoursEnd: '07:00',
    })
  })

  it.each(['default', 'off'])(
    'should store no hours for the mode %s',
    async (mode) => {
      const saveMock = mockRepositories()
      const app = await setupApp()

      const response = await app.inject({
        method: 'PUT',
        url: '/notifications',
        payload: { mutedAreas: [], quietHours: { mode } },
      })

      expect(response.statusCode).toBe(200)
      expect(saveMock).toHaveBeenCalledWith(5, {
        mutedAreas: [],
        quietHoursMode: mode,
        quietHoursStart: null,
        quietHoursEnd: null,
      })
    },
  )

  it.each([
    ['without an end', { mode: 'custom', start: '23:00' }],
    ['with 24:00', { mode: 'custom', start: '23:00', end: '24:00' }],
    ['with an unknown mode', { mode: 'sometimes' }],
  ])('should refuse hours %s', async (_name, quietHours) => {
    const saveMock = mockRepositories()
    const app = await setupApp()

    const response = await app.inject({
      method: 'PUT',
      url: '/notifications',
      payload: { mutedAreas: [], quietHours },
    })

    expect(response.statusCode).toBe(400)
    expect(saveMock).not.toHaveBeenCalled()
  })

  it.each([[['nowhere']], [['orders', 'orders']]])(
    'should refuse the muted areas %j',
    async (mutedAreas) => {
      const saveMock = mockRepositories()
      const app = await setupApp()

      const response = await app.inject({
        method: 'PUT',
        url: '/notifications',
        payload: { mutedAreas, quietHours: { mode: 'default' } },
      })

      expect(response.statusCode).toBe(400)
      expect(saveMock).not.toHaveBeenCalled()
    },
  )

  it('should answer userNotFound when the user is gone', async () => {
    const saveMock = mockRepositories()
    saveMock.mockResolvedValue(false)
    const app = await setupApp()

    const response = await app.inject({
      method: 'PUT',
      url: '/notifications',
      payload: { mutedAreas: [], quietHours: { mode: 'default' } },
    })

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe('userNotFound')
  })
})

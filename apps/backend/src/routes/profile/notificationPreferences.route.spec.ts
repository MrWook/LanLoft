import {
  NotificationArea,
  QuietHoursMode,
} from '@repo/shared/src/api/notificationAreas'
import { describe, expect, it, vi } from 'vitest'
import NotificationPreferencesRepository from '../../db/repository/NotificationPreferences'
import SettingsRepository from '../../db/repository/Settings'
import setupFastify from '../../../tests/setup/setupFastify'

import route from './notificationPreferences.route'
import type { ErrorBody } from '~/tests/utils/errorBody'
import type { NotificationPreferencesPayload } from '@repo/shared/src/api/profile/notificationPreferences.schema'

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

const mockSettings = (start: string, end: string) =>
  vi
    .spyOn(SettingsRepository.prototype, 'findValue')
    .mockImplementation(async (name) =>
      name === 'quietHoursStart'
        ? start
        : name === 'quietHoursEnd'
          ? end
          : null,
    )

describe('GET /profile/notifications', () => {
  it('should answer the defaults for a user that never saved', async () => {
    vi.spyOn(
      NotificationPreferencesRepository.prototype,
      'findByUserIds',
    ).mockResolvedValue(
      new Map([
        [
          5,
          {
            mutedAreas: [],
            quietHoursMode: QuietHoursMode.DEFAULT,
            quietHoursStart: null,
            quietHoursEnd: null,
            doNotDisturbUntil: null,
          },
        ],
      ]),
    )
    mockSettings('01:00', '09:00')
    const app = await setupApp()

    const response = await app.inject({ method: 'GET', url: '/notifications' })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({
      mutedAreas: [],
      quietHours: { mode: 'default' },
      defaultQuietHours: { start: '01:00', end: '09:00' },
    })
  })

  it('should answer no default hours when the setting is empty', async () => {
    vi.spyOn(
      NotificationPreferencesRepository.prototype,
      'findByUserIds',
    ).mockResolvedValue(
      new Map([
        [
          5,
          {
            mutedAreas: [],
            quietHoursMode: QuietHoursMode.DEFAULT,
            quietHoursStart: null,
            quietHoursEnd: null,
            doNotDisturbUntil: null,
          },
        ],
      ]),
    )
    mockSettings('', '')
    const app = await setupApp()

    const response = await app.inject({ method: 'GET', url: '/notifications' })

    expect(
      response.json<NotificationPreferencesPayload>().defaultQuietHours,
    ).toBeNull()
  })

  it('should answer the muted areas and the custom hours', async () => {
    vi.spyOn(
      NotificationPreferencesRepository.prototype,
      'findByUserIds',
    ).mockResolvedValue(
      new Map([
        [
          5,
          {
            mutedAreas: [NotificationArea.ORDERS],
            quietHoursMode: QuietHoursMode.CUSTOM,
            quietHoursStart: '23:00',
            quietHoursEnd: '07:00',
            doNotDisturbUntil: null,
          },
        ],
      ]),
    )
    mockSettings('01:00', '09:00')
    const app = await setupApp()

    const response = await app.inject({ method: 'GET', url: '/notifications' })

    expect(response.json()).toEqual({
      mutedAreas: ['orders'],
      quietHours: { mode: 'custom', start: '23:00', end: '07:00' },
      defaultQuietHours: { start: '01:00', end: '09:00' },
    })
  })

  it('should answer userNotFound for a user that is gone', async () => {
    vi.spyOn(
      NotificationPreferencesRepository.prototype,
      'findByUserIds',
    ).mockResolvedValue(new Map())
    mockSettings('01:00', '09:00')
    const app = await setupApp()

    const response = await app.inject({ method: 'GET', url: '/notifications' })

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe('userNotFound')
  })
})

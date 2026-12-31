import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import AnnouncementsRepository from '../../../db/repository/Announcements'
import SettingsRepository from '../../../db/repository/Settings'
import NotificationPreferencesRepository from '../../../db/repository/NotificationPreferences'
import UsersRepository from '../../../db/repository/Users'
import {
  NotificationArea,
  QuietHoursMode,
} from '@repo/shared/src/api/notificationAreas'
import { UserStatus } from '@repo/shared/src/api/typeList.schema'
import setupFastify from '../../../../tests/setup/setupFastify'
import createTestConfig from '../../../../tests/setup/createTestConfig'
import registerJwt from '../../../../tests/setup/registerJwt'
import listAnnouncementsRoute from './list.route'
import type { ListAnnouncementsPayloadSchema } from '@repo/shared/src/api/general/announcements/listAnnouncements.schema'

const setupApp = async () => {
  const app = await setupFastify()
  app.decorate('config', createTestConfig())
  await registerJwt(app)
  app.register(listAnnouncementsRoute, { prefix: '/announcements' })
  await app.ready()
  return app
}

// The route reads the user again, so the session needs the stored user as well
const mockSession = (status = UserStatus.ACTIVE) =>
  vi.spyOn(UsersRepository.prototype, 'findSession').mockResolvedValue({
    username: 'user1',
    status,
    permissionGroupId: 2,
    isSuper: false,
    mustChangePassword: false,
    passwordChangedAt: null,
  })

const tokenOf = (app: Awaited<ReturnType<typeof setupApp>>) =>
  app.jwt.sign(
    { userId: 5, username: 'user1', permissionGroupId: 2, isSuper: false },
    { expiresIn: '3d' },
  )

describe('GET /general/announcements', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2019-11-22T13:00:00.000Z'))
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('should list the newest announcements with the server time', async () => {
    vi.spyOn(SettingsRepository.prototype, 'findAll').mockResolvedValue([
      { name: 'lanPartyStart', value: '2019-11-21' },
    ])
    const findNewestMock = vi
      .spyOn(AnnouncementsRepository.prototype, 'findNewest')
      .mockResolvedValue([
        {
          id: 2,
          message: 'Pizza ist da',
          createdAt: new Date('2019-11-22T12:00:00.000Z'),
          personal: true,
          silent: false,
          takeoverUntil: new Date('2019-11-22T13:02:00.000Z'),
        },
      ])

    const app = await setupApp()
    const response = await app.inject({
      method: 'GET',
      url: '/announcements',
    })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({
      serverTime: '2019-11-22T13:00:00.000Z',
      announcements: [
        {
          id: 2,
          message: 'Pizza ist da',
          createdAt: '2019-11-22T12:00:00.000Z',
          personal: true,
          silent: false,
          takeoverUntil: '2019-11-22T13:02:00.000Z',
        },
      ],
      quiet: false,
    })
    expect(findNewestMock).toHaveBeenCalledOnce()
    // 00:00 of the start day in the party's default time zone (Europe/Berlin), whatever the zone of the machine
    expect(findNewestMock).toHaveBeenCalledWith(
      new Date('2019-11-20T23:00:00.000Z'),
      10,
      null,
    )
  })

  it('should list without a start when the setting is missing', async () => {
    vi.spyOn(SettingsRepository.prototype, 'findAll').mockResolvedValue([])
    const findNewestMock = vi
      .spyOn(AnnouncementsRepository.prototype, 'findNewest')
      .mockResolvedValue([])

    const app = await setupApp()
    const response = await app.inject({
      method: 'GET',
      url: '/announcements',
    })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({
      serverTime: '2019-11-22T13:00:00.000Z',
      announcements: [],
      quiet: false,
    })
    expect(findNewestMock).toHaveBeenCalledWith(null, 10, null)
  })

  it('should list the announcements targeted at a logged in user as well', async () => {
    vi.spyOn(SettingsRepository.prototype, 'findAll').mockResolvedValue([])
    const findNewestMock = vi
      .spyOn(AnnouncementsRepository.prototype, 'findNewest')
      .mockResolvedValue([])
    mockSession()
    vi.spyOn(
      NotificationPreferencesRepository.prototype,
      'findByUserIds',
    ).mockResolvedValue(new Map())
    const app = await setupApp()

    const response = await app.inject({
      method: 'GET',
      url: '/announcements',
      cookies: { authorization: tokenOf(app) },
    })

    expect(response.statusCode).toBe(200)
    expect(findNewestMock).toHaveBeenCalledWith(null, 10, 5)
  })

  it('should silence the public announcements for a user who muted the area, not the targeted ones', async () => {
    vi.spyOn(SettingsRepository.prototype, 'findAll').mockResolvedValue([])
    const createdAt = new Date('2019-11-22T12:00:00.000Z')
    vi.spyOn(AnnouncementsRepository.prototype, 'findNewest').mockResolvedValue(
      [
        {
          id: 1,
          message: 'Pizza',
          createdAt,
          personal: false,
          silent: false,
          takeoverUntil: null,
        },
        {
          id: 2,
          message: 'Order',
          createdAt,
          personal: true,
          silent: false,
          takeoverUntil: null,
        },
      ],
    )
    mockSession()
    vi.spyOn(
      NotificationPreferencesRepository.prototype,
      'findByUserIds',
    ).mockResolvedValue(
      new Map([
        [
          5,
          {
            mutedAreas: [NotificationArea.ANNOUNCEMENTS],
            quietHoursMode: QuietHoursMode.OFF,
            quietHoursStart: null,
            quietHoursEnd: null,
            doNotDisturbUntil: null,
          },
        ],
      ]),
    )
    const app = await setupApp()

    const response = await app.inject({
      method: 'GET',
      url: '/announcements',
      cookies: { authorization: tokenOf(app) },
    })

    expect(
      response
        .json<{ announcements: { id: number; silent: boolean }[] }>()
        .announcements.map(({ id, silent }) => ({
          id,
          silent,
        })),
    ).toEqual([
      { id: 1, silent: true },
      { id: 2, silent: false },
    ])
  })

  it('should treat a blocked user like a visitor', async () => {
    vi.spyOn(SettingsRepository.prototype, 'findAll').mockResolvedValue([])
    const findNewestMock = vi
      .spyOn(AnnouncementsRepository.prototype, 'findNewest')
      .mockResolvedValue([])
    mockSession(UserStatus.BLOCKED)
    const app = await setupApp()

    const response = await app.inject({
      method: 'GET',
      url: '/announcements',
      cookies: { authorization: tokenOf(app) },
    })

    expect(response.statusCode).toBe(200)
    expect(findNewestMock).toHaveBeenCalledWith(null, 10, null)
  })

  it('should list only the public announcements of a logged in user when asked to', async () => {
    vi.spyOn(SettingsRepository.prototype, 'findAll').mockResolvedValue([])
    const findNewestMock = vi
      .spyOn(AnnouncementsRepository.prototype, 'findNewest')
      .mockResolvedValue([])
    const app = await setupApp()

    const response = await app.inject({
      method: 'GET',
      url: '/announcements?publicOnly=true',
      cookies: { authorization: tokenOf(app) },
    })

    expect(response.statusCode).toBe(200)
    expect(findNewestMock).toHaveBeenCalledWith(null, 10, null)
  })

  it('should treat a forged token like a visitor', async () => {
    vi.spyOn(SettingsRepository.prototype, 'findAll').mockResolvedValue([])
    const findNewestMock = vi
      .spyOn(AnnouncementsRepository.prototype, 'findNewest')
      .mockResolvedValue([])
    const app = await setupApp()

    const response = await app.inject({
      method: 'GET',
      url: '/announcements',
      cookies: { authorization: 'not-a-token' },
    })

    expect(response.statusCode).toBe(200)
    expect(findNewestMock).toHaveBeenCalledWith(null, 10, null)
  })

  describe('quiet', () => {
    // 13:00 UTC is 14:00 in the default time zone Europe/Berlin
    const nightAroundNow = [
      { name: 'quietHoursStart', value: '13:30' },
      { name: 'quietHoursEnd', value: '14:30' },
    ]

    const mockLists = () => {
      vi.spyOn(
        AnnouncementsRepository.prototype,
        'findNewest',
      ).mockResolvedValue([])
    }

    it('should be quiet for a logged in user at night', async () => {
      vi.spyOn(SettingsRepository.prototype, 'findAll').mockResolvedValue(
        nightAroundNow,
      )
      mockLists()
      mockSession()
      const preferencesMock = vi
        .spyOn(NotificationPreferencesRepository.prototype, 'findByUserIds')
        .mockResolvedValue(new Map())
      const app = await setupApp()

      const response = await app.inject({
        method: 'GET',
        url: '/announcements',
        cookies: { authorization: tokenOf(app) },
      })

      expect(response.json<ListAnnouncementsPayloadSchema>().quiet).toBe(true)
      expect(preferencesMock).toHaveBeenCalledWith([5])
    })

    it('should follow the own hours of the user', async () => {
      vi.spyOn(SettingsRepository.prototype, 'findAll').mockResolvedValue(
        nightAroundNow,
      )
      mockLists()
      mockSession()
      vi.spyOn(
        NotificationPreferencesRepository.prototype,
        'findByUserIds',
      ).mockResolvedValue(
        new Map([
          [
            5,
            {
              mutedAreas: [],
              quietHoursMode: QuietHoursMode.OFF,
              quietHoursStart: null,
              quietHoursEnd: null,
              doNotDisturbUntil: null,
            },
          ],
        ]),
      )
      const app = await setupApp()

      const response = await app.inject({
        method: 'GET',
        url: '/announcements',
        cookies: { authorization: tokenOf(app) },
      })

      expect(response.json<ListAnnouncementsPayloadSchema>().quiet).toBe(false)
    })

    it('should never be quiet for a guest, who has no preferences', async () => {
      vi.spyOn(SettingsRepository.prototype, 'findAll').mockResolvedValue(
        nightAroundNow,
      )
      mockLists()
      const preferencesMock = vi.spyOn(
        NotificationPreferencesRepository.prototype,
        'findByUserIds',
      )
      const app = await setupApp()

      const response = await app.inject({
        method: 'GET',
        url: '/announcements',
      })

      expect(response.json<ListAnnouncementsPayloadSchema>().quiet).toBe(false)
      expect(preferencesMock).not.toHaveBeenCalled()
    })

    it('should never be quiet for the public ones only, even with a token', async () => {
      vi.spyOn(SettingsRepository.prototype, 'findAll').mockResolvedValue(
        nightAroundNow,
      )
      mockLists()
      const preferencesMock = vi.spyOn(
        NotificationPreferencesRepository.prototype,
        'findByUserIds',
      )
      const app = await setupApp()

      const response = await app.inject({
        method: 'GET',
        url: '/announcements?publicOnly=true',
        cookies: { authorization: tokenOf(app) },
      })

      expect(response.json<ListAnnouncementsPayloadSchema>().quiet).toBe(false)
      expect(preferencesMock).not.toHaveBeenCalled()
    })
  })
})

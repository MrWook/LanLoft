import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { parseISO } from 'date-fns'
import AnnouncementsRepository from '../../../db/repository/Announcements'
import SettingsRepository from '../../../db/repository/Settings'
import setupFastify from '../../../../tests/setup/setupFastify'
import createTestConfig from '../../../../tests/setup/createTestConfig'
import registerJwt from '../../../../tests/setup/registerJwt'
import listAnnouncementsRoute from './list.route'

const setupApp = async () => {
  const app = await setupFastify()
  app.decorate('config', createTestConfig())
  await registerJwt(app)
  app.register(listAnnouncementsRoute, { prefix: '/announcements' })
  await app.ready()
  return app
}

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
        },
      ],
    })
    expect(findNewestMock).toHaveBeenCalledOnce()
    expect(findNewestMock).toHaveBeenCalledWith(
      parseISO('2019-11-21'),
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
    })
    expect(findNewestMock).toHaveBeenCalledWith(null, 10, null)
  })

  it('should list the announcements targeted at a logged in user as well', async () => {
    vi.spyOn(SettingsRepository.prototype, 'findAll').mockResolvedValue([])
    const findNewestMock = vi
      .spyOn(AnnouncementsRepository.prototype, 'findNewest')
      .mockResolvedValue([])
    const app = await setupApp()

    const response = await app.inject({
      method: 'GET',
      url: '/announcements',
      cookies: {
        authorization: app.jwt.sign(
          {
            userId: 5,
            username: 'user1',
            permissionGroupId: 2,
            isSuper: false,
          },
          { expiresIn: '3d' },
        ),
      },
    })

    expect(response.statusCode).toBe(200)
    expect(findNewestMock).toHaveBeenCalledWith(null, 10, 5)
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
      cookies: {
        authorization: app.jwt.sign(
          {
            userId: 5,
            username: 'user1',
            permissionGroupId: 2,
            isSuper: false,
          },
          { expiresIn: '3d' },
        ),
      },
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
})

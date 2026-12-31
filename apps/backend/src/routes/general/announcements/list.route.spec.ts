import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { parseISO } from 'date-fns'
import AnnouncementsRepository from '../../../db/repository/Announcements'
import SettingsRepository from '../../../db/repository/Settings'
import setupFastify from '../../../../tests/setup/setupFastify'
import listAnnouncementsRoute from './list.route'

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
        },
      ])

    const app = await setupFastify()
    app.register(listAnnouncementsRoute, { prefix: '/announcements' })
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
        },
      ],
    })
    expect(findNewestMock).toHaveBeenCalledOnce()
    expect(findNewestMock).toHaveBeenCalledWith(parseISO('2019-11-21'), 10)
  })

  it('should list without a start when the setting is missing', async () => {
    vi.spyOn(SettingsRepository.prototype, 'findAll').mockResolvedValue([])
    const findNewestMock = vi
      .spyOn(AnnouncementsRepository.prototype, 'findNewest')
      .mockResolvedValue([])

    const app = await setupFastify()
    app.register(listAnnouncementsRoute, { prefix: '/announcements' })
    const response = await app.inject({
      method: 'GET',
      url: '/announcements',
    })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({
      serverTime: '2019-11-22T13:00:00.000Z',
      announcements: [],
    })
    expect(findNewestMock).toHaveBeenCalledWith(null, 10)
  })
})

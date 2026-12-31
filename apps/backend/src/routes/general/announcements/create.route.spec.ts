import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import AnnouncementsRepository from '../../../db/repository/Announcements'
import setupFastify from '../../../../tests/setup/setupFastify'
import createAnnouncementRoute from './create.route'

describe('POST /general/announcements', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2019-11-22T13:00:00.000Z'))
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('should create the trimmed message with the current time', async () => {
    const createMock = vi
      .spyOn(AnnouncementsRepository.prototype, 'create')
      .mockResolvedValue({ id: 7 })

    const app = await setupFastify()
    app.register(createAnnouncementRoute, { prefix: '/announcements' })
    const response = await app.inject({
      method: 'POST',
      url: '/announcements',
      payload: { message: '  Pizza ist da  ' },
    })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ id: 7 })
    expect(createMock).toHaveBeenCalledOnce()
    expect(createMock).toHaveBeenCalledWith({
      message: 'Pizza ist da',
      createdAt: new Date('2019-11-22T13:00:00.000Z'),
    })
  })

  it('should accept 280 characters', async () => {
    vi.spyOn(AnnouncementsRepository.prototype, 'create').mockResolvedValue({
      id: 8,
    })

    const app = await setupFastify()
    app.register(createAnnouncementRoute, { prefix: '/announcements' })
    const response = await app.inject({
      method: 'POST',
      url: '/announcements',
      payload: { message: 'x'.repeat(280) },
    })

    expect(response.statusCode).toBe(200)
  })

  it.each([
    ['an empty message', ''],
    ['only whitespace', '   \n '],
    ['281 characters', 'x'.repeat(281)],
  ])('should reject %s', async (_name, message) => {
    const createMock = vi.spyOn(AnnouncementsRepository.prototype, 'create')

    const app = await setupFastify()
    app.register(createAnnouncementRoute, { prefix: '/announcements' })
    const response = await app.inject({
      method: 'POST',
      url: '/announcements',
      payload: { message },
    })

    expect(response.statusCode).toBe(400)
    expect(createMock).not.toHaveBeenCalled()
  })
})

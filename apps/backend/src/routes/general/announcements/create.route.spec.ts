import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { type RouteOptions } from 'fastify'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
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

  // The permission check reads the name, a renamed route would lose the permissions granted for it
  it('should need a permission and publish the announcements topic', async () => {
    const app = await setupFastify()
    const routes: Pick<RouteOptions, 'method' | 'config'>[] = []
    app.addHook('onRoute', ({ method, config }) => {
      routes.push({ method, config })
    })
    await app.register(createAnnouncementRoute, { prefix: '/announcements' })

    expect(routes).toEqual([
      {
        method: 'POST',
        config: {
          name: 'announcementsCreate',
          isPermissionNeeded: true,
          liveUpdateTopics: [LiveUpdateTopic.ANNOUNCEMENTS],
        },
      },
    ])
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
    expect(createMock).toHaveBeenCalledWith(
      {
        message: 'Pizza ist da',
        createdAt: new Date('2019-11-22T13:00:00.000Z'),
      },
      [],
    )
  })

  it('should create an announcement for the given users', async () => {
    const createMock = vi
      .spyOn(AnnouncementsRepository.prototype, 'create')
      .mockResolvedValue({ id: 9 })

    const app = await setupFastify()
    app.register(createAnnouncementRoute, { prefix: '/announcements' })
    const response = await app.inject({
      method: 'POST',
      url: '/announcements',
      payload: { message: 'Deine Pizza ist fertig', userIds: [3, 5] },
    })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ id: 9 })
    expect(createMock).toHaveBeenCalledWith(
      {
        message: 'Deine Pizza ist fertig',
        createdAt: new Date('2019-11-22T13:00:00.000Z'),
      },
      [3, 5],
    )
  })

  it('should refuse a user that does not exist', async () => {
    vi.spyOn(AnnouncementsRepository.prototype, 'create').mockResolvedValue(
      null,
    )

    const app = await setupFastify()
    app.register(createAnnouncementRoute, { prefix: '/announcements' })
    const response = await app.inject({
      method: 'POST',
      url: '/announcements',
      payload: { message: 'Deine Pizza ist fertig', userIds: [404] },
    })

    expect(response.statusCode).toBe(400)
    expect(response.json()).toMatchObject({
      code: 'announcementRecipientNotFound',
    })
  })

  it.each([
    ['the same user twice', [3, 3]],
    ['a user id that is no number', ['anna']],
  ])('should reject %s', async (_name, userIds) => {
    const createMock = vi.spyOn(AnnouncementsRepository.prototype, 'create')

    const app = await setupFastify()
    app.register(createAnnouncementRoute, { prefix: '/announcements' })
    const response = await app.inject({
      method: 'POST',
      url: '/announcements',
      payload: { message: 'Deine Pizza ist fertig', userIds },
    })

    expect(response.statusCode).toBe(400)
    expect(createMock).not.toHaveBeenCalled()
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

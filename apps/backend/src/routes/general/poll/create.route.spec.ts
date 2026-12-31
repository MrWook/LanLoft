import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { type RouteOptions } from 'fastify'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import PollRepository from '../../../db/repository/Poll'
import setupFastify from '../../../../tests/setup/setupFastify'
import createPollRoute from './create.route'

const body = {
  title: '  Next game  ',
  description: ' Pick one ',
  expires: '2019-11-22T15:00:00.000Z',
  multiSelect: true,
  items: [' Quake ', 'Unreal'],
}

const inject = async (payload: object) => {
  const app = await setupFastify()
  app.register(createPollRoute, { prefix: '/poll' })
  return await app.inject({ method: 'POST', url: '/poll', payload })
}

describe('POST /general/poll', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2019-11-22T13:00:00.000Z'))
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  // The permission check reads the name, a renamed route would lose the permissions granted for it
  it('should need a permission and publish the polls topic', async () => {
    const app = await setupFastify()
    const routes: Pick<RouteOptions, 'method' | 'config'>[] = []
    app.addHook('onRoute', ({ method, config }) => {
      routes.push({ method, config })
    })
    await app.register(createPollRoute, { prefix: '/poll' })

    expect(routes).toEqual([
      {
        method: 'POST',
        config: {
          name: 'pollCreate',
          isPermissionNeeded: true,
          liveUpdateTopics: [LiveUpdateTopic.POLLS],
        },
      },
    ])
  })

  it('should create the trimmed poll with the current time', async () => {
    const createMock = vi
      .spyOn(PollRepository.prototype, 'create')
      .mockResolvedValue({ id: 4 })

    const response = await inject(body)

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ id: 4 })
    expect(createMock).toHaveBeenCalledWith(
      {
        title: 'Next game',
        description: 'Pick one',
        expires: new Date('2019-11-22T15:00:00.000Z'),
        createdAt: new Date('2019-11-22T13:00:00.000Z'),
        multiSelect: true,
      },
      ['Quake', 'Unreal'],
    )
  })

  it('should accept an empty description', async () => {
    vi.spyOn(PollRepository.prototype, 'create').mockResolvedValue({ id: 4 })

    const response = await inject({ ...body, description: '' })

    expect(response.statusCode).toBe(200)
  })

  it.each([
    ['a title of only whitespace', { title: '   ' }],
    ['a title over 191 characters', { title: 'x'.repeat(192) }],
    ['a single item', { items: ['Quake'] }],
    ['more than 20 items', { items: Array.from({ length: 21 }, String) }],
    ['an empty item', { items: ['Quake', ' '] }],
    ['an expiry that is not a date-time', { expires: 'tomorrow' }],
  ])('should reject %s', async (_name, change) => {
    const createMock = vi.spyOn(PollRepository.prototype, 'create')

    const response = await inject({ ...body, ...change })

    expect(response.statusCode).toBe(400)
    expect(createMock).not.toHaveBeenCalled()
  })
})

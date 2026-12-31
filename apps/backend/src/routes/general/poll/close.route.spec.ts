import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { type RouteOptions } from 'fastify'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import PollRepository from '../../../db/repository/Poll'
import setupFastify from '../../../../tests/setup/setupFastify'
import closePollRoute from './close.route'

describe('PUT /general/poll/:id/close', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2019-11-22T13:00:00.000Z'))
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('should need a permission and publish the polls topic', async () => {
    const app = await setupFastify()
    const routes: Pick<RouteOptions, 'method' | 'config'>[] = []
    app.addHook('onRoute', ({ method, config }) => {
      routes.push({ method, config })
    })
    await app.register(closePollRoute, { prefix: '/poll' })

    expect(routes).toEqual([
      {
        method: 'PUT',
        config: {
          name: 'pollClose',
          isPermissionNeeded: true,
          liveUpdateTopics: [LiveUpdateTopic.POLLS],
        },
      },
    ])
  })

  it('should close the poll now', async () => {
    const closeMock = vi
      .spyOn(PollRepository.prototype, 'close')
      .mockResolvedValue(true)

    const app = await setupFastify()
    app.register(closePollRoute, { prefix: '/poll' })
    const response = await app.inject({ method: 'PUT', url: '/poll/3/close' })

    expect(response.statusCode).toBe(200)
    expect(closeMock).toHaveBeenCalledWith(
      3,
      new Date('2019-11-22T13:00:00.000Z'),
    )
  })

  it('should answer 404 for an unknown poll', async () => {
    vi.spyOn(PollRepository.prototype, 'close').mockResolvedValue(false)

    const app = await setupFastify()
    app.register(closePollRoute, { prefix: '/poll' })
    const response = await app.inject({ method: 'PUT', url: '/poll/3/close' })

    expect(response.statusCode).toBe(404)
  })
})

import { describe, expect, it, vi } from 'vitest'
import { type RouteOptions } from 'fastify'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import PollRepository from '../../../db/repository/Poll'
import setupFastify from '../../../../tests/setup/setupFastify'
import removePollRoute from './remove.route'

describe('DELETE /general/poll/:id', () => {
  it('should need a permission and publish the polls topic', async () => {
    const app = await setupFastify()
    const routes: Pick<RouteOptions, 'method' | 'config'>[] = []
    app.addHook('onRoute', ({ method, config }) => {
      routes.push({ method, config })
    })
    await app.register(removePollRoute, { prefix: '/poll' })

    expect(routes).toEqual([
      {
        method: 'DELETE',
        config: {
          name: 'pollDelete',
          isPermissionNeeded: true,
          liveUpdateTopics: [LiveUpdateTopic.POLLS],
        },
      },
    ])
  })

  it('should remove the poll', async () => {
    const removeMock = vi
      .spyOn(PollRepository.prototype, 'remove')
      .mockResolvedValue(true)

    const app = await setupFastify()
    app.register(removePollRoute, { prefix: '/poll' })
    const response = await app.inject({ method: 'DELETE', url: '/poll/3' })

    expect(response.statusCode).toBe(200)
    expect(removeMock).toHaveBeenCalledWith(3)
  })

  it('should reject a non-numeric id', async () => {
    const removeMock = vi.spyOn(PollRepository.prototype, 'remove')

    const app = await setupFastify()
    app.register(removePollRoute, { prefix: '/poll' })
    const response = await app.inject({ method: 'DELETE', url: '/poll/abc' })

    expect(response.statusCode).toBe(400)
    expect(removeMock).not.toHaveBeenCalled()
  })

  it('should answer 404 for an entry that does not exist', async () => {
    vi.spyOn(PollRepository.prototype, 'remove').mockResolvedValue(false)

    const app = await setupFastify()
    app.register(removePollRoute, { prefix: '/poll' })
    const response = await app.inject({
      method: 'DELETE',
      url: '/poll/99',
    })

    expect(response.statusCode).toBe(404)
  })
})

import { describe, expect, it, vi } from 'vitest'
import { type RouteOptions } from 'fastify'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import SeatingRepository from '../../../db/repository/Seating'
import setupFastify from '../../../../tests/setup/setupFastify'
import clearSeatsRoute from './clear.route'

describe('POST /admin/seating/clear', () => {
  it('should need a permission and publish the seating topic', async () => {
    const app = await setupFastify()
    const routes: Pick<RouteOptions, 'method' | 'config'>[] = []
    app.addHook('onRoute', ({ method, config }) => {
      routes.push({ method, config })
    })
    await app.register(clearSeatsRoute)

    expect(routes).toEqual([
      {
        method: 'POST',
        config: {
          name: 'seatingClear',
          isPermissionNeeded: true,
          liveUpdateTopics: [LiveUpdateTopic.SEATING],
        },
      },
    ])
  })

  it('should free every seat', async () => {
    const clearMock = vi
      .spyOn(SeatingRepository.prototype, 'clearSeats')
      .mockResolvedValue()

    const app = await setupFastify()
    app.register(clearSeatsRoute, { prefix: '/seating' })
    const response = await app.inject({ method: 'POST', url: '/seating/clear' })

    expect(response.statusCode).toBe(200)
    expect(clearMock).toHaveBeenCalledOnce()
  })
})

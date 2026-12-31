import { describe, expect, it, vi } from 'vitest'
import { type RouteOptions } from 'fastify'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import SeatingRepository from '../../../db/repository/Seating'
import setupFastify from '../../../../tests/setup/setupFastify'
import activateSeatingPlanRoute from './activate.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

const inject = async (url: string) => {
  const app = await setupFastify()
  app.register(activateSeatingPlanRoute, { prefix: '/seating' })
  return await app.inject({ method: 'POST', url })
}

describe('POST /admin/seating/:id/activate', () => {
  it('should need a permission and publish the seating topic', async () => {
    const app = await setupFastify()
    const routes: Pick<RouteOptions, 'method' | 'config'>[] = []
    app.addHook('onRoute', ({ method, config }) => {
      routes.push({ method, config })
    })
    await app.register(activateSeatingPlanRoute)

    expect(routes).toEqual([
      {
        method: 'POST',
        config: {
          name: 'seatingPlanActivate',
          isPermissionNeeded: true,
          liveUpdateTopics: [LiveUpdateTopic.SEATING],
        },
      },
    ])
  })

  it('should activate the plan', async () => {
    const activateMock = vi
      .spyOn(SeatingRepository.prototype, 'activatePlan')
      .mockResolvedValue(true)

    const response = await inject('/seating/5/activate')

    expect(response.statusCode).toBe(200)
    expect(activateMock).toHaveBeenCalledExactlyOnceWith(5)
  })

  it('should fail for an unknown plan', async () => {
    vi.spyOn(SeatingRepository.prototype, 'activatePlan').mockResolvedValue(
      false,
    )

    const response = await inject('/seating/5/activate')

    expect(response.statusCode).toBe(404)
    expect(response.json<ErrorBody>().code).toBe('notFound')
  })
})

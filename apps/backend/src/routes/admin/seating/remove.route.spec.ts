import { describe, expect, it, vi } from 'vitest'
import { type RouteOptions } from 'fastify'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import SeatingRepository from '../../../db/repository/Seating'
import SeatingError from '../../../services/seating/SeatingError'
import { ErrorCodes } from '../../../fastify/errors/customErrors'
import setupFastify from '../../../../tests/setup/setupFastify'
import removeSeatingPlanRoute from './remove.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

const inject = async (url: string) => {
  const app = await setupFastify()
  app.register(removeSeatingPlanRoute, { prefix: '/seating' })
  return await app.inject({ method: 'DELETE', url })
}

describe('DELETE /admin/seating/:id', () => {
  it('should need a permission and publish the seating topic', async () => {
    const app = await setupFastify()
    const routes: Pick<RouteOptions, 'method' | 'config'>[] = []
    app.addHook('onRoute', ({ method, config }) => {
      routes.push({ method, config })
    })
    await app.register(removeSeatingPlanRoute)

    expect(routes).toEqual([
      {
        method: 'DELETE',
        config: {
          name: 'seatingPlanDelete',
          isPermissionNeeded: true,
          liveUpdateTopics: [LiveUpdateTopic.SEATING],
        },
      },
    ])
  })

  it('should remove the plan', async () => {
    const removeMock = vi
      .spyOn(SeatingRepository.prototype, 'removePlan')
      .mockResolvedValue(true)

    const response = await inject('/seating/5')

    expect(response.statusCode).toBe(200)
    expect(removeMock).toHaveBeenCalledExactlyOnceWith(5)
  })

  it('should fail for an unknown plan', async () => {
    vi.spyOn(SeatingRepository.prototype, 'removePlan').mockResolvedValue(false)

    const response = await inject('/seating/5')

    expect(response.statusCode).toBe(404)
    expect(response.json<ErrorBody>().code).toBe('notFound')
  })

  it('should refuse the active plan', async () => {
    vi.spyOn(SeatingRepository.prototype, 'removePlan').mockRejectedValue(
      new SeatingError(ErrorCodes.seatingPlanActive),
    )

    const response = await inject('/seating/5')

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe('seatingPlanActive')
  })
})

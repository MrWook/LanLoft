import { describe, expect, it, vi } from 'vitest'
import { type InjectOptions, type RouteOptions } from 'fastify'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import SeatingRepository from '../../../db/repository/Seating'
import setupFastify from '../../../../tests/setup/setupFastify'
import createSeatingPlanRoute from './create.route'

const inject = async (payload: InjectOptions['payload']) => {
  const app = await setupFastify()
  app.register(createSeatingPlanRoute, { prefix: '/seating' })
  return await app.inject({ method: 'POST', url: '/seating', payload })
}

describe('POST /admin/seating', () => {
  it('should need a permission and publish the seating topic', async () => {
    const app = await setupFastify()
    const routes: Pick<RouteOptions, 'method' | 'config'>[] = []
    app.addHook('onRoute', ({ method, config }) => {
      routes.push({ method, config })
    })
    await app.register(createSeatingPlanRoute, { prefix: '/seating' })

    expect(routes).toEqual([
      {
        method: 'POST',
        config: {
          name: 'seatingPlanCreate',
          isPermissionNeeded: true,
          liveUpdateTopics: [LiveUpdateTopic.SEATING],
        },
      },
    ])
  })

  it('should create the plan with the trimmed name', async () => {
    const createMock = vi
      .spyOn(SeatingRepository.prototype, 'createPlan')
      .mockResolvedValue({ id: 4 })

    const response = await inject({
      name: '  Halle  ',
      widthCm: 1200,
      depthCm: 1960,
    })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ id: 4 })
    expect(createMock).toHaveBeenCalledWith({
      name: 'Halle',
      widthCm: 1200,
      depthCm: 1960,
    })
  })

  it.each([
    { name: '   ', widthCm: 1200, depthCm: 1960 },
    { name: 'Halle', widthCm: 50, depthCm: 1960 },
    { name: 'Halle', widthCm: 1200, depthCm: 50_001 },
    { name: 'Halle', widthCm: 1200.5, depthCm: 1960 },
  ])('should refuse %o', async (payload) => {
    const createMock = vi.spyOn(SeatingRepository.prototype, 'createPlan')

    const response = await inject(payload)

    expect(response.statusCode).toBe(400)
    expect(createMock).not.toHaveBeenCalled()
  })
})

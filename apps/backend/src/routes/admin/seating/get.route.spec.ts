import { describe, expect, it, vi } from 'vitest'
import { type RouteOptions } from 'fastify'
import SeatingRepository from '../../../db/repository/Seating'
import setupFastify from '../../../../tests/setup/setupFastify'
import getSeatingPlanRoute from './get.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

const inject = async (url: string) => {
  const app = await setupFastify()
  app.register(getSeatingPlanRoute, { prefix: '/seating' })
  return await app.inject({ method: 'GET', url })
}

describe('GET /admin/seating/:id', () => {
  it('should need a permission', async () => {
    const app = await setupFastify()
    const routes: Pick<RouteOptions, 'method' | 'config'>[] = []
    app.addHook('onRoute', ({ method, config }) => {
      routes.push({ method, config })
    })
    await app.register(getSeatingPlanRoute)

    expect(routes.filter((route) => route.method === 'GET')).toEqual([
      {
        method: 'GET',
        config: { name: 'seatingPlanGet', isPermissionNeeded: true },
      },
    ])
  })

  it('should answer with the plan', async () => {
    const plan = {
      id: 3,
      name: 'Turnhalle',
      widthCm: 2000,
      depthCm: 3000,
      isActive: false,
      version: 0,
      elements: [],
    }
    const findMock = vi
      .spyOn(SeatingRepository.prototype, 'findPlan')
      .mockResolvedValue(plan)

    const response = await inject('/seating/3')

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual(plan)
    expect(findMock).toHaveBeenCalledWith(3)
  })

  it('should fail for an unknown plan', async () => {
    vi.spyOn(SeatingRepository.prototype, 'findPlan').mockResolvedValue(null)

    const response = await inject('/seating/3')

    expect(response.statusCode).toBe(404)
    expect(response.json<ErrorBody>().code).toBe('notFound')
  })
})

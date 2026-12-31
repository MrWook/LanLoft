import { describe, expect, it, vi } from 'vitest'
import { type RouteOptions } from 'fastify'
import SeatingRepository from '../../../db/repository/Seating'
import setupFastify from '../../../../tests/setup/setupFastify'
import listSeatingPlansRoute from './list.route'

describe('GET /admin/seating', () => {
  it('should need a permission', async () => {
    const app = await setupFastify()
    const routes: Pick<RouteOptions, 'method' | 'config'>[] = []
    app.addHook('onRoute', ({ method, config }) => {
      routes.push({ method, config })
    })
    await app.register(listSeatingPlansRoute, { prefix: '/seating' })

    // Fastify adds a HEAD route of its own for every GET route
    expect(routes.filter((route) => route.method === 'GET')).toEqual([
      {
        method: 'GET',
        config: { name: 'seatingPlansList', isPermissionNeeded: true },
      },
    ])
  })

  it('should list the plans', async () => {
    const plans = [
      {
        id: 1,
        name: 'Halle',
        widthCm: 1200,
        depthCm: 1960,
        isActive: true,
        seatCount: 54,
        occupiedCount: 12,
      },
    ]
    vi.spyOn(SeatingRepository.prototype, 'findPlans').mockResolvedValue(plans)

    const app = await setupFastify()
    app.register(listSeatingPlansRoute, { prefix: '/seating' })
    const response = await app.inject({ method: 'GET', url: '/seating' })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual(plans)
  })
})

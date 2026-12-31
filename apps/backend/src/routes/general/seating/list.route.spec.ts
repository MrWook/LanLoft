import { describe, expect, it, vi } from 'vitest'
import { type RouteOptions } from 'fastify'
import {
  SeatingElementKind,
  SeatingSide,
} from '@repo/shared/src/api/general/seating/seatingTypes'
import type { SeatingPlanEntry } from '@repo/shared/src/api/general/seating/seatingPlan.schema'
import SeatingRepository from '../../../db/repository/Seating'
import setupFastify from '../../../../tests/setup/setupFastify'
import listSeatingRoute from './list.route'

const plan: SeatingPlanEntry = {
  id: 1,
  name: 'Halle',
  widthCm: 1200,
  depthCm: 1960,
  isActive: true,
  version: 0,
  elements: [
    {
      id: 2,
      kind: SeatingElementKind.TABLE,
      label: '',
      x: 130,
      y: 160,
      widthCm: 80,
      depthCm: 180,
      seats: [
        {
          id: 3,
          side: SeatingSide.LEFT,
          position: 0,
          label: '1',
          occupant: { id: 4, username: 'anna', nickname: null, clanTag: 'CLN' },
        },
        {
          id: 5,
          side: SeatingSide.LEFT,
          position: 1,
          label: '2',
          occupant: null,
        },
      ],
    },
  ],
}

describe('GET /general/seating', () => {
  it('should be public', async () => {
    const app = await setupFastify()
    const routes: Pick<RouteOptions, 'method' | 'config'>[] = []
    app.addHook('onRoute', ({ method, config }) => {
      routes.push({ method, config })
    })
    await app.register(listSeatingRoute, { prefix: '/seating' })

    // Fastify adds a HEAD route of its own for every GET route
    expect(routes.filter((route) => route.method === 'GET')).toEqual([
      {
        method: 'GET',
        config: { name: 'seatingList', isPermissionNeeded: false },
      },
    ])
  })

  it('should answer with the active plan', async () => {
    vi.spyOn(SeatingRepository.prototype, 'findActivePlan').mockResolvedValue(
      plan,
    )

    const app = await setupFastify()
    app.register(listSeatingRoute, { prefix: '/seating' })
    const response = await app.inject({ method: 'GET', url: '/seating' })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ plan })
  })

  it('should answer with null without an active plan', async () => {
    vi.spyOn(SeatingRepository.prototype, 'findActivePlan').mockResolvedValue(
      null,
    )

    const app = await setupFastify()
    app.register(listSeatingRoute, { prefix: '/seating' })
    const response = await app.inject({ method: 'GET', url: '/seating' })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ plan: null })
  })
})

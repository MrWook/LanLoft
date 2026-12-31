import { describe, expect, it, vi } from 'vitest'
import PartiesRepository from '../../../db/repository/Parties'
import { routeConfigsOf } from '../../../../tests/tournament/routeHarness'
import { setupPartiesApp } from '../../../../tests/parties/partiesApp'
import listRoute from './list.route'

describe('GET /general/parties', () => {
  it('is public', async () => {
    // Fastify adds a HEAD next to every GET
    const routes = await routeConfigsOf(listRoute)
    expect(routes.filter(({ method }) => method === 'GET')).toEqual([
      {
        method: 'GET',
        config: { name: 'partiesList', isPermissionNeeded: false },
      },
    ])
  })

  it('lists the archived parties with the numbers of their cards, not their recaps', async () => {
    vi.spyOn(PartiesRepository.prototype, 'findAll').mockResolvedValue([
      {
        id: 2,
        name: 'LanLoft 2026',
        start: new Date('2026-11-20T00:00:00.000Z'),
        end: new Date('2026-11-22T00:00:00.000Z'),
        attendees: 42,
        tournaments: 3,
      },
    ])
    const app = await setupPartiesApp(listRoute)

    const response = await app.inject({ method: 'GET', url: '/parties' })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({
      parties: [
        {
          id: 2,
          name: 'LanLoft 2026',
          start: '2026-11-20T00:00:00.000Z',
          end: '2026-11-22T00:00:00.000Z',
          attendees: 42,
          tournaments: 3,
        },
      ],
    })
  })
})

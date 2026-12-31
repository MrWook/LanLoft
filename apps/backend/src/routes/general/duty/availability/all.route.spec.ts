import { describe, expect, it, vi } from 'vitest'
import DutyAvailabilityRepository from '../../../../db/repository/DutyAvailability'
import {
  injectAs,
  routeConfigsOf,
} from '../../../../../tests/tournament/routeHarness'
import allRoute from './all.route'

describe('GET /general/duty/availability/all', () => {
  it('should need the dutyList permission', async () => {
    const routes = await routeConfigsOf(allRoute)

    expect(routes.map(({ method }) => method)).toContain('GET')
    for (const { config } of routes) {
      expect(config).toEqual({ name: 'dutyList', isPermissionNeeded: true })
    }
  })

  it("should list everyone's availability to a dutyList holder", async () => {
    const all = [
      {
        userId: 8,
        displayName: 'Bea',
        ranges: [
          {
            start: '2026-11-20T08:00:00.000Z',
            end: '2026-11-20T10:00:00.000Z',
            note: 'Bar',
          },
        ],
        preferences: '',
      },
    ]
    vi.spyOn(DutyAvailabilityRepository.prototype, 'findAll').mockResolvedValue(
      all,
    )

    const response = await injectAs(
      allRoute,
      { method: 'GET', url: '/general/duty/availability/all' },
      undefined,
      '/general/duty/availability',
    )

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual(all)
  })
})

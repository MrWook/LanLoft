import { describe, expect, it, vi } from 'vitest'
import DutyAvailabilityRepository from '../../../../db/repository/DutyAvailability'
import {
  injectAs,
  routeConfigsOf,
} from '../../../../../tests/tournament/routeHarness'
import ownRoute from './own.route'

describe('GET /general/duty/availability', () => {
  it('should need the dutyList permission', async () => {
    const routes = await routeConfigsOf(ownRoute)

    expect(routes.map(({ method }) => method)).toContain('GET')
    for (const { config } of routes) {
      expect(config).toEqual({ name: 'dutyList', isPermissionNeeded: true })
    }
  })

  it('should return the ranges and text of the logged in user', async () => {
    const own = {
      ranges: [
        {
          start: '2026-11-20T08:00:00.000Z',
          end: '2026-11-20T10:00:00.000Z',
          note: null,
        },
      ],
      preferences: 'Bar',
    }
    const findMock = vi
      .spyOn(DutyAvailabilityRepository.prototype, 'findOwn')
      .mockResolvedValue(own)

    const response = await injectAs(
      ownRoute,
      { method: 'GET', url: '/general/duty/availability' },
      undefined,
      '/general/duty/availability',
    )

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual(own)
    expect(findMock).toHaveBeenCalledWith(5)
  })
})

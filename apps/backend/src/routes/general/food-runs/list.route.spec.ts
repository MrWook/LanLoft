import { describe, expect, it, vi } from 'vitest'
import {
  FoodRunPayment,
  FoodRunStatus,
} from '@repo/shared/src/api/general/foodRuns/foodRunTypes'
import FoodRunRepository from '../../../db/repository/FoodRuns'
import {
  ATTENDEE,
  injectAs,
  routeConfigsOf,
} from '../../../../tests/tournament/routeHarness'
import listRoute from './list.route'

const entry = {
  id: 4,
  title: 'Pizza',
  status: FoodRunStatus.OPEN,
  deadline: '2026-11-24T18:00:00.000Z',
  hostDisplayName: 'user1',
  participantCount: 2,
  total: 2400,
  ownShare: 800,
  isHost: false,
  ownPayment: {
    payment: FoodRunPayment.CASH,
    chargedAmount: 0,
    paidAt: '2026-11-24T19:00:00.000Z',
  },
}

// The shared route harness mounts every route under the /tournaments prefix, so the URLs below start with it.
describe('GET /general/food-runs', () => {
  it('should need the foodRunsList permission', async () => {
    // Fastify also registers a HEAD route for a GET one
    expect(await routeConfigsOf(listRoute)).toContainEqual({
      method: 'GET',
      config: { name: 'foodRunsList', isPermissionNeeded: true },
    })
  })

  it('should list the runs with the own share of the user who asks', async () => {
    const listMock = vi
      .spyOn(FoodRunRepository.prototype, 'list')
      .mockResolvedValue([entry])

    const response = await injectAs(listRoute, {
      method: 'GET',
      url: '/tournaments',
    })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual([entry])
    expect(listMock).toHaveBeenCalledExactlyOnceWith(ATTENDEE.userId)
  })

  it('should answer 401 without a user', async () => {
    const listMock = vi.spyOn(FoodRunRepository.prototype, 'list')

    const response = await injectAs(
      listRoute,
      { method: 'GET', url: '/tournaments' },
      null,
    )

    expect(response.statusCode).toBe(401)
    expect(listMock).not.toHaveBeenCalled()
  })
})

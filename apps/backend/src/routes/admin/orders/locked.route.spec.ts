import { describe, expect, it, vi } from 'vitest'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import OrdersRepository from '../../../db/repository/Orders'
import {
  injectAs,
  routeConfigsOf,
} from '../../../../tests/tournament/routeHarness'
import lockedRoute from './locked.route'

const set = async (
  payload: object = { isLocked: true },
  url = '/tournaments/4/locked',
) => await injectAs(lockedRoute, { method: 'PUT', url, payload })

describe('PUT /admin/orders/:id/locked', () => {
  it('should need a permission and publish the orders topic', async () => {
    expect(await routeConfigsOf(lockedRoute)).toEqual([
      {
        method: 'PUT',
        config: {
          name: 'ordersAdminUpdate',
          isPermissionNeeded: true,
          liveUpdateTopics: [LiveUpdateTopic.ORDERS],
        },
      },
    ])
  })

  it.each([true, false])('should set the flag to %s', async (isLocked) => {
    const setLockedMock = vi
      .spyOn(OrdersRepository.prototype, 'setLocked')
      .mockResolvedValue(true)

    const response = await set({ isLocked })

    expect(response.statusCode).toBe(200)
    expect(setLockedMock).toHaveBeenCalledExactlyOnceWith(4, isLocked)
  })

  it('should answer 404 for an unknown order', async () => {
    vi.spyOn(OrdersRepository.prototype, 'setLocked').mockResolvedValue(false)

    const response = await set()

    expect(response.statusCode).toBe(404)
  })

  it.each([
    ['no flag', {}],
    ['a flag that is no boolean', { isLocked: 'yes' }],
  ])('should reject %s', async (_name, payload) => {
    const setLockedMock = vi.spyOn(OrdersRepository.prototype, 'setLocked')

    const response = await set(payload)

    expect(response.statusCode).toBe(400)
    expect(setLockedMock).not.toHaveBeenCalled()
  })

  it('should reject a non-numeric id', async () => {
    const setLockedMock = vi.spyOn(OrdersRepository.prototype, 'setLocked')

    const response = await set(undefined, '/tournaments/abc/locked')

    expect(response.statusCode).toBe(400)
    expect(setLockedMock).not.toHaveBeenCalled()
  })
})

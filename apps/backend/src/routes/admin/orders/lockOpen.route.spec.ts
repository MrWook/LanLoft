import { describe, expect, it, vi } from 'vitest'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import OrdersRepository from '../../../db/repository/Orders'
import {
  injectAs,
  routeConfigsOf,
} from '../../../../tests/tournament/routeHarness'
import lockOpenRoute from './lockOpen.route'
import lockedRoute from './locked.route'
import statusRoute from './status.route'

describe('PUT /admin/orders/lock-open', () => {
  it('should need a permission and publish the orders topic', async () => {
    expect(await routeConfigsOf(lockOpenRoute)).toEqual([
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

  it('should lock the open orders and answer how many it caught', async () => {
    const lockOpenMock = vi
      .spyOn(OrdersRepository.prototype, 'lockOpen')
      .mockResolvedValue(3)

    const response = await injectAs(lockOpenRoute, {
      method: 'PUT',
      url: '/tournaments/lock-open',
    })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ locked: 3 })
    expect(lockOpenMock).toHaveBeenCalledOnce()
  })

  it('should answer 0 when no open order was left to lock', async () => {
    vi.spyOn(OrdersRepository.prototype, 'lockOpen').mockResolvedValue(0)

    const response = await injectAs(lockOpenRoute, {
      method: 'PUT',
      url: '/tournaments/lock-open',
    })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ locked: 0 })
  })

  it('should not be taken for the order id of the other PUT routes', async () => {
    const lockOpenMock = vi
      .spyOn(OrdersRepository.prototype, 'lockOpen')
      .mockResolvedValue(3)
    const setLockedMock = vi.spyOn(OrdersRepository.prototype, 'setLocked')
    const updateStatusMock = vi.spyOn(
      OrdersRepository.prototype,
      'updateStatus',
    )

    const response = await injectAs(
      async (fastify) => {
        await fastify.register(statusRoute)
        await fastify.register(lockedRoute)
        await fastify.register(lockOpenRoute)
      },
      { method: 'PUT', url: '/tournaments/lock-open' },
    )

    expect(response.statusCode).toBe(200)
    expect(lockOpenMock).toHaveBeenCalledOnce()
    expect(setLockedMock).not.toHaveBeenCalled()
    expect(updateStatusMock).not.toHaveBeenCalled()
  })
})

import { describe, expect, it, vi } from 'vitest'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import OrderCatalogRepository from '../../../../db/repository/OrderCatalog'
import OrderError from '../../../../services/orders/OrderError'
import { ErrorCodes } from '../../../../fastify/errors/customErrors'
import {
  captureAudits,
  injectAs,
  routeConfigsOf,
} from '../../../../../tests/tournament/routeHarness'
import restockRoute from './restock.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

const restock = async (
  quantity: number,
  prepare?: Parameters<typeof injectAs>[4],
) =>
  await injectAs(
    restockRoute,
    {
      method: 'POST',
      url: '/tournaments/3/restock',
      payload: { quantity },
    },
    undefined,
    undefined,
    prepare,
  )

describe('POST /admin/orders/shopping-list/:id/restock', () => {
  it('should need a permission and publish the orders topic', async () => {
    expect(await routeConfigsOf(restockRoute)).toEqual([
      {
        method: 'POST',
        config: {
          name: 'ordersRestock',
          isPermissionNeeded: true,
          liveUpdateTopics: [LiveUpdateTopic.ORDERS],
        },
      },
    ])
  })

  it('should answer the new stock and audit the id and the quantity', async () => {
    const restockMock = vi
      .spyOn(OrderCatalogRepository.prototype, 'restock')
      .mockResolvedValue(14)
    const { audits, prepare } = captureAudits()

    const response = await restock(10, prepare)

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ stock: 14 })
    expect(restockMock).toHaveBeenCalledExactlyOnceWith(3, 10)
    expect(audits).toEqual([
      expect.objectContaining({
        change: { quantity: 10, stock: { to: 14 } },
      }),
    ])
  })

  it('should answer not found for a missing or unlimited item', async () => {
    vi.spyOn(OrderCatalogRepository.prototype, 'restock').mockResolvedValue(
      null,
    )

    const response = await restock(10)

    expect(response.statusCode).toBe(404)
  })

  it('should answer a stock past the maximum with conflict', async () => {
    vi.spyOn(OrderCatalogRepository.prototype, 'restock').mockRejectedValue(
      new OrderError(ErrorCodes.orderStockTooHigh),
    )

    const response = await restock(10)

    expect(response.statusCode).toBe(409)
    expect(response.json<ErrorBody>().code).toBe(ErrorCodes.orderStockTooHigh)
  })

  it('should refuse a quantity of 0', async () => {
    const restockMock = vi.spyOn(OrderCatalogRepository.prototype, 'restock')

    const response = await restock(0)

    expect(response.statusCode).toBe(400)
    expect(restockMock).not.toHaveBeenCalled()
  })
})

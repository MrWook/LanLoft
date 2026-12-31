import { describe, expect, it, vi } from 'vitest'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import OrdersRepository from '../../../db/repository/Orders'
import { ErrorCodes } from '../../../fastify/errors/customErrors'
import OrderError from '../../../services/orders/OrderError'
import {
  injectAs,
  routeConfigsOf,
} from '../../../../tests/tournament/routeHarness'
import paidRoute from './paid.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

const set = async (
  payload: object = { isPaid: true },
  url = '/tournaments/4/paid',
) => await injectAs(paidRoute, { method: 'PUT', url, payload })

describe('PUT /admin/orders/:id/paid', () => {
  it('should need a permission and publish the orders topic', async () => {
    expect(await routeConfigsOf(paidRoute)).toEqual([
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

  it.each([true, false])('should set the flag to %s', async (isPaid) => {
    const setPaidMock = vi
      .spyOn(OrdersRepository.prototype, 'setPaid')
      .mockResolvedValue(true)

    const response = await set({ isPaid })

    expect(response.statusCode).toBe(200)
    expect(setPaidMock).toHaveBeenCalledExactlyOnceWith(4, isPaid)
  })

  it('should answer 404 for an unknown order', async () => {
    vi.spyOn(OrdersRepository.prototype, 'setPaid').mockResolvedValue(false)

    const response = await set()

    expect(response.statusCode).toBe(404)
  })

  it('should answer with the code of an order paid from the balance', async () => {
    vi.spyOn(OrdersRepository.prototype, 'setPaid').mockRejectedValue(
      new OrderError(ErrorCodes.orderPaidByBalance),
    )

    const response = await set({ isPaid: false })

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe('orderPaidByBalance')
  })

  it.each([
    ['no flag', {}],
    ['a flag that is no boolean', { isPaid: 'yes' }],
  ])('should reject %s', async (_name, payload) => {
    const setPaidMock = vi.spyOn(OrdersRepository.prototype, 'setPaid')

    const response = await set(payload)

    expect(response.statusCode).toBe(400)
    expect(setPaidMock).not.toHaveBeenCalled()
  })

  it('should reject a non-numeric id', async () => {
    const setPaidMock = vi.spyOn(OrdersRepository.prototype, 'setPaid')

    const response = await set(undefined, '/tournaments/abc/paid')

    expect(response.statusCode).toBe(400)
    expect(setPaidMock).not.toHaveBeenCalled()
  })
})

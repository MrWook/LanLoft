import { describe, expect, it, vi } from 'vitest'
import { BalanceTransactionKind } from '@repo/shared/src/api/general/orders/orderTypes'
import type { OwnBalancePayload } from '@repo/shared/src/api/general/orders/balance.schema'
import BalanceRepository from '../../../db/repository/Balance'
import {
  ATTENDEE,
  injectAs,
  routeConfigsOf,
} from '../../../../tests/tournament/routeHarness'
import balanceRoute from './balance.route'

const balance: OwnBalancePayload = {
  balance: 1250,
  hasCard: true,
  transactions: [
    {
      id: 3,
      kind: BalanceTransactionKind.PAYMENT,
      amount: -250,
      orderId: 4,
      foodRunId: null,
      createdAt: '2019-11-22T13:00:00.000Z',
    },
    {
      id: 2,
      kind: BalanceTransactionKind.TOP_UP,
      amount: 1500,
      orderId: null,
      foodRunId: null,
      createdAt: '2019-11-22T12:00:00.000Z',
    },
  ],
}

describe('GET /general/orders/balance', () => {
  it('should need a permission and publish no topic', async () => {
    // Fastify also registers a HEAD route for a GET one
    expect(await routeConfigsOf(balanceRoute)).toContainEqual({
      method: 'GET',
      config: { name: 'ordersList', isPermissionNeeded: true },
    })
  })

  it('should answer the balance of the user who asks, and no other', async () => {
    const findOwnMock = vi
      .spyOn(BalanceRepository.prototype, 'findOwn')
      .mockResolvedValue(balance)

    const response = await injectAs(
      balanceRoute,
      { method: 'GET', url: '/tournaments/balance?userId=99' },
      { ...ATTENDEE, userId: 7 },
    )

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual(balance)
    expect(findOwnMock).toHaveBeenCalledExactlyOnceWith(7)
  })

  it('should answer 401 without a user', async () => {
    const findOwnMock = vi.spyOn(BalanceRepository.prototype, 'findOwn')

    const response = await injectAs(
      balanceRoute,
      { method: 'GET', url: '/tournaments/balance' },
      null,
    )

    expect(response.statusCode).toBe(401)
    expect(findOwnMock).not.toHaveBeenCalled()
  })
})

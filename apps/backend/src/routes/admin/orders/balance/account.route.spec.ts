import { describe, expect, it, vi } from 'vitest'
import { BalanceTransactionKind } from '@repo/shared/src/api/general/orders/orderTypes'
import type { BalanceAccountDetails } from '@repo/shared/src/api/admin/orders/adminBalance.schema'
import BalanceRepository from '../../../../db/repository/Balance'
import {
  injectAs,
  routeConfigsOf,
} from '../../../../../tests/tournament/routeHarness'
import accountRoute from './account.route'

const account: BalanceAccountDetails = {
  userId: 5,
  username: 'alice',
  cardUid: 'A1B2C3D4',
  balance: 1250,
  transactions: [
    {
      id: 2,
      kind: BalanceTransactionKind.TOP_UP,
      amount: 1500,
      orderId: null,
      foodRunId: null,
      createdAt: '2019-11-22T12:00:00.000Z',
    },
  ],
  hasMore: false,
}

const find = async (url = '/tournaments/5') =>
  await injectAs(accountRoute, { method: 'GET', url })

describe('GET /admin/orders/balance/:userId', () => {
  it('should need a permission and publish no topic', async () => {
    // Fastify also registers a HEAD route for a GET one
    expect(await routeConfigsOf(accountRoute)).toContainEqual({
      method: 'GET',
      config: { name: 'ordersBalanceView', isPermissionNeeded: true },
    })
  })

  it('should answer the account of the user', async () => {
    const findAccountMock = vi
      .spyOn(BalanceRepository.prototype, 'findAccount')
      .mockResolvedValue(account)

    const response = await find()

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual(account)
    expect(findAccountMock).toHaveBeenCalledExactlyOnceWith(5, undefined)
  })

  it('should hand the cursor of the older bookings to the repository', async () => {
    const findAccountMock = vi
      .spyOn(BalanceRepository.prototype, 'findAccount')
      .mockResolvedValue({ ...account, hasMore: true })

    const response = await find('/tournaments/5?before=2')

    expect(response.statusCode).toBe(200)
    expect(response.json<BalanceAccountDetails>().hasMore).toBe(true)
    expect(findAccountMock).toHaveBeenCalledExactlyOnceWith(5, 2)
  })

  it.each(['abc', '0'])('should reject the cursor %s', async (before) => {
    const findAccountMock = vi.spyOn(BalanceRepository.prototype, 'findAccount')

    const response = await find(`/tournaments/5?before=${before}`)

    expect(response.statusCode).toBe(400)
    expect(findAccountMock).not.toHaveBeenCalled()
  })

  it('should answer 404 for an unknown user', async () => {
    vi.spyOn(BalanceRepository.prototype, 'findAccount').mockResolvedValue(null)

    const response = await find()

    expect(response.statusCode).toBe(404)
  })

  it.each(['abc', '0'])('should reject the id %s', async (id) => {
    const findAccountMock = vi.spyOn(BalanceRepository.prototype, 'findAccount')

    const response = await find(`/tournaments/${id}`)

    expect(response.statusCode).toBe(400)
    expect(findAccountMock).not.toHaveBeenCalled()
  })
})

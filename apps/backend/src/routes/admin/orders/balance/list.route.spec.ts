import { describe, expect, it, vi } from 'vitest'
import type { BalanceAccount } from '@repo/shared/src/api/admin/orders/adminBalance.schema'
import BalanceRepository from '../../../../db/repository/Balance'
import {
  injectAs,
  routeConfigsOf,
} from '../../../../../tests/tournament/routeHarness'
import listRoute from './list.route'

const accounts: BalanceAccount[] = [
  { userId: 5, username: 'alice', cardUid: 'A1B2C3D4', balance: 1250 },
  { userId: 6, username: 'bob', cardUid: null, balance: 0 },
]

describe('GET /admin/orders/balance', () => {
  it('should need a permission and publish no topic', async () => {
    // Fastify also registers a HEAD route for a GET one
    expect(await routeConfigsOf(listRoute)).toContainEqual({
      method: 'GET',
      config: { name: 'ordersBalanceView', isPermissionNeeded: true },
    })
  })

  it('should list the accounts', async () => {
    const findAccountsMock = vi
      .spyOn(BalanceRepository.prototype, 'findAccounts')
      .mockResolvedValue(accounts)

    const response = await injectAs(listRoute, {
      method: 'GET',
      url: '/tournaments',
    })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual(accounts)
    expect(findAccountsMock).toHaveBeenCalledOnce()
  })
})

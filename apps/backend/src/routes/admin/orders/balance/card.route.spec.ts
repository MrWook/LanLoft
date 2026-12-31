import { describe, expect, it, vi } from 'vitest'
import BalanceRepository from '../../../../db/repository/Balance'
import setupFastify from '../../../../../tests/setup/setupFastify'
import {
  injectAs,
  routeConfigsOf,
} from '../../../../../tests/tournament/routeHarness'
import accountRoute from './account.route'
import cardRoute from './card.route'

const find = async (uid = 'a1:b2:c3:d4') =>
  await injectAs(cardRoute, {
    method: 'GET',
    url: `/tournaments/cards/${uid}`,
  })

describe('GET /admin/orders/balance/cards/:uid', () => {
  it('should need a permission and publish no topic', async () => {
    // Fastify also registers a HEAD route for a GET one
    expect(await routeConfigsOf(cardRoute)).toContainEqual({
      method: 'GET',
      config: { name: 'ordersBalanceView', isPermissionNeeded: true },
    })
  })

  it('should answer the user who holds the card', async () => {
    const findUserIdByCardMock = vi
      .spyOn(BalanceRepository.prototype, 'findUserIdByCard')
      .mockResolvedValue(5)

    const response = await find()

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ userId: 5 })
    expect(findUserIdByCardMock).toHaveBeenCalledExactlyOnceWith('a1:b2:c3:d4')
  })

  it('should answer a null user with 200 for a card nobody holds', async () => {
    vi.spyOn(BalanceRepository.prototype, 'findUserIdByCard').mockResolvedValue(
      null,
    )

    const response = await find('04A1B2C3')

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ userId: null })
  })

  it('should be reached next to the account route, which shares its prefix', async () => {
    const findUserIdByCardMock = vi
      .spyOn(BalanceRepository.prototype, 'findUserIdByCard')
      .mockResolvedValue(5)
    const findAccountMock = vi.spyOn(BalanceRepository.prototype, 'findAccount')
    const app = await setupFastify()
    app.addHook('onRequest', async (request) => {
      request.user = {
        userId: 1,
        username: 'admin',
        permissionGroupId: 1,
        isSuper: true,
        exp: new Date(),
      }
    })
    app.register(accountRoute, { prefix: '/api/admin/orders/balance' })
    app.register(cardRoute, { prefix: '/api/admin/orders/balance' })

    const response = await app.inject({
      method: 'GET',
      url: '/api/admin/orders/balance/cards/a1:b2:c3:d4',
    })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ userId: 5 })
    expect(findUserIdByCardMock).toHaveBeenCalledExactlyOnceWith('a1:b2:c3:d4')
    expect(findAccountMock).not.toHaveBeenCalled()
  })
})

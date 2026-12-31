import { afterEach, describe, expect, it, vi } from 'vitest'
import OrderCatalogRepository from '../../../../db/repository/OrderCatalog'
import OrdersRepository from '../../../../db/repository/Orders'
import SettingsRepository from '../../../../db/repository/Settings'
import {
  injectAs,
  routeConfigsOf,
} from '../../../../../tests/tournament/routeHarness'
import listRoute from './list.route'
import type { ShoppingListPayload } from '@repo/shared/src/api/admin/orders/shoppingList.schema'

const setting = (name: string, value: string) => ({ name, value })

const cola = {
  id: 3,
  name: 'Cola',
  stock: 4,
  minStock: 10,
  restockAlertedAt: new Date('2026-11-21T12:00:00.000Z'),
}

const list = async () =>
  await injectAs(listRoute, { method: 'GET', url: '/tournaments' })

describe('GET /admin/orders/shopping-list', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('should need a permission and publish no topic', async () => {
    // Fastify also registers a HEAD route for a GET one
    expect(await routeConfigsOf(listRoute)).toContainEqual({
      method: 'GET',
      config: { name: 'ordersShoppingList', isPermissionNeeded: true },
    })
  })

  it('should answer the amount to bring the stock back to the minimum outside the party', async () => {
    vi.useFakeTimers({ now: new Date('2026-11-01T12:00:00.000Z') })
    vi.spyOn(
      OrderCatalogRepository.prototype,
      'findShortItems',
    ).mockResolvedValue([cola])
    vi.spyOn(SettingsRepository.prototype, 'findAll').mockResolvedValue([
      setting('lanPartyStart', '2026-11-20'),
      setting('lanPartyEnd', '2026-11-22'),
      setting('timeZone', 'UTC'),
    ] as never)
    vi.spyOn(OrdersRepository.prototype, 'findSoldSince').mockResolvedValue(
      new Map([[3, 100]]),
    )

    const response = await list()

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({
      items: [
        {
          id: 3,
          name: 'Cola',
          stock: 4,
          minStock: 10,
          restockAlertedAt: '2026-11-21T12:00:00.000Z',
          toBuy: 6,
        },
      ],
    })
  })

  it('should project the sales of the party so far into the hours left', async () => {
    // 12 hours into a party of 3 days: 60 sold, so 5 per hour, 60 hours left
    vi.useFakeTimers({ now: new Date('2026-11-20T12:00:00.000Z') })
    vi.spyOn(
      OrderCatalogRepository.prototype,
      'findShortItems',
    ).mockResolvedValue([{ ...cola, restockAlertedAt: null }])
    vi.spyOn(SettingsRepository.prototype, 'findAll').mockResolvedValue([
      setting('lanPartyStart', '2026-11-20'),
      setting('lanPartyEnd', '2026-11-22'),
      setting('timeZone', 'UTC'),
    ] as never)
    const soldMock = vi
      .spyOn(OrdersRepository.prototype, 'findSoldSince')
      .mockResolvedValue(new Map([[3, 60]]))

    const response = await list()

    expect(soldMock).toHaveBeenCalledExactlyOnceWith(
      [3],
      new Date('2026-11-20T00:00:00.000Z'),
    )
    expect(response.json<ShoppingListPayload>().items).toEqual([
      expect.objectContaining({ restockAlertedAt: null, toBuy: 296 }),
    ])
  })

  it('should answer no items without reading the settings when nothing is short', async () => {
    vi.spyOn(
      OrderCatalogRepository.prototype,
      'findShortItems',
    ).mockResolvedValue([])
    const settingsMock = vi.spyOn(SettingsRepository.prototype, 'findAll')

    const response = await list()

    expect(response.json()).toEqual({ items: [] })
    expect(settingsMock).not.toHaveBeenCalled()
  })
})

import { describe, expect, it, vi } from 'vitest'
import {
  type Discount,
  DiscountKind,
  DiscountTargetKind,
} from '@repo/shared/src/api/admin/orders/discounts.schema'
import DiscountsRepository from '../../../../db/repository/Discounts'
import {
  injectAs,
  routeConfigsOf,
} from '../../../../../tests/tournament/routeHarness'
import listRoute from './list.route'

const discounts: Discount[] = [
  {
    id: 1,
    name: 'Happy Hour',
    kind: DiscountKind.PERCENT,
    value: 20,
    startsAt: '2026-12-27T18:00:00.000Z',
    endsAt: '2026-12-29T18:00:00.000Z',
    dailyFrom: '22:00',
    dailyUntil: '02:00',
    isActive: true,
    targets: [{ kind: DiscountTargetKind.ITEM_TAG, targetId: 4 }],
  },
]

describe('GET /admin/orders/discounts', () => {
  it('needs the catalog list permission and publishes nothing', async () => {
    // Fastify also registers a HEAD route for a GET one
    expect(await routeConfigsOf(listRoute)).toContainEqual({
      method: 'GET',
      config: { name: 'ordersCatalogList', isPermissionNeeded: true },
    })
  })

  it('lists the discounts', async () => {
    vi.spyOn(DiscountsRepository.prototype, 'findAll').mockResolvedValue(
      discounts,
    )

    const response = await injectAs(listRoute, {
      method: 'GET',
      url: '/tournaments',
    })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual(discounts)
  })
})

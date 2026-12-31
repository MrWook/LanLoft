import { describe, expect, it, vi } from 'vitest'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import {
  type DiscountBody,
  DiscountKind,
  DiscountTargetKind,
} from '@repo/shared/src/api/admin/orders/discounts.schema'
import DiscountsRepository from '../../../../db/repository/Discounts'
import {
  injectAs,
  routeConfigsOf,
} from '../../../../../tests/tournament/routeHarness'
import editRoute from './edit.route'

const discount: DiscountBody = {
  name: 'Mate',
  kind: DiscountKind.FIXED_PRICE,
  value: 150,
  startsAt: '2026-12-27T18:00:00.000Z',
  endsAt: '2026-12-29T18:00:00.000Z',
  dailyFrom: null,
  dailyUntil: null,
  isActive: false,
  targets: [{ kind: DiscountTargetKind.ITEM, targetId: 2 }],
}

const edit = async (body: object = discount, url = '/tournaments/5') =>
  await injectAs(editRoute, { method: 'PUT', url, payload: body })

describe('PUT /admin/orders/discounts/:id', () => {
  it('publishes ORDERS on a change', async () => {
    expect(await routeConfigsOf(editRoute)).toEqual([
      {
        method: 'PUT',
        config: {
          name: 'ordersCatalogEdit',
          isPermissionNeeded: true,
          liveUpdateTopics: [LiveUpdateTopic.ORDERS],
        },
      },
    ])
  })

  it('updates the discount', async () => {
    const updateMock = vi
      .spyOn(DiscountsRepository.prototype, 'update')
      .mockResolvedValue(true)

    const response = await edit()

    expect(response.statusCode).toBe(200)
    expect(updateMock).toHaveBeenCalledWith(5, {
      ...discount,
      startsAt: new Date(discount.startsAt),
      endsAt: new Date(discount.endsAt),
    })
  })

  it('answers 404 discountNotFound for an unknown discount', async () => {
    vi.spyOn(DiscountsRepository.prototype, 'update').mockResolvedValue(false)

    const response = await edit()

    expect(response.statusCode).toBe(404)
    expect(response.json<{ code: string }>().code).toBe('discountNotFound')
  })

  it('refuses a percent of 0', async () => {
    const updateMock = vi.spyOn(DiscountsRepository.prototype, 'update')

    const response = await edit({
      ...discount,
      kind: DiscountKind.PERCENT,
      value: 0,
    })

    expect(response.statusCode).toBe(400)
    expect(response.json<{ code: string }>().code).toBe('discountInvalid')
    expect(updateMock).not.toHaveBeenCalled()
  })

  it('rejects a non-numeric id', async () => {
    const updateMock = vi.spyOn(DiscountsRepository.prototype, 'update')

    const response = await edit(discount, '/tournaments/abc')

    expect(response.statusCode).toBe(400)
    expect(updateMock).not.toHaveBeenCalled()
  })
})

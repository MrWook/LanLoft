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
import createRoute from './create.route'

const discount: DiscountBody = {
  name: 'Happy Hour',
  kind: DiscountKind.PERCENT,
  value: 20,
  startsAt: '2026-12-27T18:00:00.000Z',
  endsAt: '2026-12-29T18:00:00.000Z',
  dailyFrom: '22:00',
  dailyUntil: '02:00',
  isActive: true,
  targets: [{ kind: DiscountTargetKind.ITEM_TAG, targetId: 4 }],
}

const create = async (body: object = discount) =>
  await injectAs(createRoute, {
    method: 'POST',
    url: '/tournaments',
    payload: body,
  })

describe('POST /admin/orders/discounts', () => {
  it('publishes ORDERS on a change', async () => {
    expect(await routeConfigsOf(createRoute)).toEqual([
      {
        method: 'POST',
        config: {
          name: 'ordersCatalogEdit',
          isPermissionNeeded: true,
          liveUpdateTopics: [LiveUpdateTopic.ORDERS],
        },
      },
    ])
  })

  it('creates the discount with a trimmed name and parsed dates', async () => {
    const createMock = vi
      .spyOn(DiscountsRepository.prototype, 'create')
      .mockResolvedValue({ id: 7 })

    const response = await create({ ...discount, name: '  Happy Hour ' })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ id: 7 })
    expect(createMock).toHaveBeenCalledWith({
      ...discount,
      startsAt: new Date('2026-12-27T18:00:00.000Z'),
      endsAt: new Date('2026-12-29T18:00:00.000Z'),
    })
  })

  it('takes a fixed price of 0 and no daily window', async () => {
    const createMock = vi
      .spyOn(DiscountsRepository.prototype, 'create')
      .mockResolvedValue({ id: 8 })

    const response = await create({
      ...discount,
      kind: DiscountKind.FIXED_PRICE,
      value: 0,
      dailyFrom: null,
      dailyUntil: null,
    })

    expect(response.statusCode).toBe(200)
    expect(createMock).toHaveBeenCalledWith(
      expect.objectContaining({
        value: 0,
        dailyFrom: null,
        dailyUntil: null,
      }) as unknown,
    )
  })

  it.each([
    ['refuses a percent of 0', { ...discount, value: 0 }],
    ['refuses a percent above 100', { ...discount, value: 101 }],
    [
      'refuses an end before the start',
      { ...discount, endsAt: '2026-12-26T18:00:00.000Z' },
    ],
    ['refuses an end at the start', { ...discount, endsAt: discount.startsAt }],
    ['refuses a daily window with one end', { ...discount, dailyUntil: null }],
  ])('%s with discountInvalid', async (_name, body) => {
    const createMock = vi.spyOn(DiscountsRepository.prototype, 'create')

    const response = await create(body)

    expect(response.statusCode).toBe(400)
    expect(response.json<{ code: string }>().code).toBe('discountInvalid')
    expect(createMock).not.toHaveBeenCalled()
  })

  it.each([
    ['no targets', { ...discount, targets: [] }],
    ['a time that is no time', { ...discount, dailyFrom: '24:00' }],
    ['an unknown kind', { ...discount, kind: 'buyTwoGetOne' }],
    ['an empty name', { ...discount, name: '   ' }],
    ['a negative value', { ...discount, value: -1 }],
  ])('rejects %s', async (_name, body) => {
    const createMock = vi.spyOn(DiscountsRepository.prototype, 'create')

    const response = await create(body)

    expect(response.statusCode).toBe(400)
    expect(createMock).not.toHaveBeenCalled()
  })
})

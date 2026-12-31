import { describe, expect, it } from 'vitest'
import {
  type DiscountBody,
  DiscountKind,
  DiscountTargetKind,
} from '@repo/shared/src/api/admin/orders/discounts.schema'
import discountValues from './discountValues'

const body = (overrides: Partial<DiscountBody> = {}): DiscountBody => ({
  name: 'Happy hour',
  kind: DiscountKind.PERCENT,
  value: 20,
  startsAt: '2026-12-30T10:00:00.000Z',
  endsAt: '2026-12-31T10:00:00.000Z',
  dailyFrom: null,
  dailyUntil: null,
  isActive: true,
  targets: [{ kind: DiscountTargetKind.ITEM, targetId: 3 }],
  ...overrides,
})

describe('discountValues', () => {
  it('turns the times into dates and trims the name', () => {
    expect(discountValues(body({ name: '  Happy hour  ' }))).toEqual({
      name: 'Happy hour',
      kind: DiscountKind.PERCENT,
      value: 20,
      startsAt: new Date('2026-12-30T10:00:00.000Z'),
      endsAt: new Date('2026-12-31T10:00:00.000Z'),
      dailyFrom: null,
      dailyUntil: null,
      isActive: true,
      targets: [{ kind: DiscountTargetKind.ITEM, targetId: 3 }],
    })
  })

  it('reads a time with an offset as its instant', () => {
    const values = discountValues(
      body({
        startsAt: '2026-12-30T11:00:00+01:00',
        endsAt: '2026-12-30T12:00:00+01:00',
      }),
    )

    expect(values?.startsAt).toEqual(new Date('2026-12-30T10:00:00.000Z'))
    expect(values?.endsAt).toEqual(new Date('2026-12-30T11:00:00.000Z'))
  })

  it.each([1, 100])('takes a percentage of %i', (value) => {
    expect(discountValues(body({ value }))?.value).toBe(value)
  })

  it.each([0, 101])('refuses a percentage of %i', (value) => {
    expect(discountValues(body({ value }))).toBeNull()
  })

  it.each([0, 1, 101, 150])('takes a fixed price of %i cents', (value) => {
    expect(
      discountValues(body({ kind: DiscountKind.FIXED_PRICE, value }))?.value,
    ).toBe(value)
  })

  it('takes a daily window with both ends', () => {
    const values = discountValues(
      body({ dailyFrom: '22:00', dailyUntil: '02:00' }),
    )

    expect(values).toMatchObject({ dailyFrom: '22:00', dailyUntil: '02:00' })
  })

  it.each([
    { dailyFrom: '22:00', dailyUntil: null },
    { dailyFrom: null, dailyUntil: '02:00' },
  ])('refuses a daily window with one end only: %o', (window) => {
    expect(discountValues(body(window))).toBeNull()
  })

  it('refuses an end equal to the start', () => {
    expect(
      discountValues(
        body({
          startsAt: '2026-12-30T10:00:00.000Z',
          endsAt: '2026-12-30T10:00:00.000Z',
        }),
      ),
    ).toBeNull()
  })

  it('refuses an end before the start', () => {
    expect(
      discountValues(
        body({
          startsAt: '2026-12-30T10:00:00.000Z',
          endsAt: '2026-12-30T09:59:59.999Z',
        }),
      ),
    ).toBeNull()
  })

  it('takes an end one millisecond after the start', () => {
    expect(
      discountValues(
        body({
          startsAt: '2026-12-30T10:00:00.000Z',
          endsAt: '2026-12-30T10:00:00.001Z',
        }),
      ),
    ).not.toBeNull()
  })
})

import { describe, expect, it } from 'vitest'
import {
  DiscountKind,
  DiscountTargetKind,
} from '../../admin/orders/discounts.schema'
import effectivePrice, {
  type ActiveDiscount,
  isDiscountRunning,
} from './effectivePrice'

// Berlin is UTC+1 in winter and UTC+2 in summer
const ZONE = 'Europe/Berlin'
const NOW = new Date('2026-12-05T12:00:00Z')

const discount = (overrides: Partial<ActiveDiscount> = {}): ActiveDiscount => ({
  id: 1,
  kind: DiscountKind.PERCENT,
  value: 20,
  startsAt: new Date('2026-12-01T00:00:00Z'),
  endsAt: new Date('2026-12-31T00:00:00Z'),
  dailyFrom: null,
  dailyUntil: null,
  isActive: true,
  targets: [{ kind: DiscountTargetKind.ITEM, targetId: 7 }],
  ...overrides,
})

const item = (listPrice = 250, tagIds: readonly number[] = []) => ({
  kind: 'item' as const,
  id: 7,
  listPrice,
  tagIds,
})

const runsAt = (running: ActiveDiscount, iso: string) =>
  isDiscountRunning(running, new Date(iso), ZONE)

describe('effectivePrice', () => {
  it('takes 20 percent off an item', () => {
    expect(effectivePrice(item(), NOW, [discount()], ZONE)).toEqual({
      price: 200,
      discountId: 1,
    })
    // 333 * 0.8 = 266.4 and 250 * 0.85 = 212.5, rounded to whole cents
    expect(effectivePrice(item(333), NOW, [discount()], ZONE).price).toBe(266)
    expect(
      effectivePrice(item(), NOW, [discount({ value: 15 })], ZONE).price,
    ).toBe(213)
  })

  it('sets a fixed price', () => {
    const fixed = discount({ id: 4, kind: DiscountKind.FIXED_PRICE, value: 99 })

    expect(effectivePrice(item(), NOW, [fixed], ZONE)).toEqual({
      price: 99,
      discountId: 4,
    })
  })

  it('ignores a fixed price above the list price', () => {
    const above = discount({ kind: DiscountKind.FIXED_PRICE, value: 300 })
    const same = discount({ kind: DiscountKind.FIXED_PRICE, value: 250 })

    expect(effectivePrice(item(), NOW, [above], ZONE)).toEqual({
      price: 250,
      discountId: null,
    })
    expect(effectivePrice(item(), NOW, [same], ZONE)).toEqual({
      price: 250,
      discountId: null,
    })
  })

  it('picks the lowest of two discounts', () => {
    const percent = discount({ id: 1, value: 20 })
    const fixed = discount({
      id: 2,
      kind: DiscountKind.FIXED_PRICE,
      value: 150,
    })

    expect(effectivePrice(item(), NOW, [percent, fixed], ZONE)).toEqual({
      price: 150,
      discountId: 2,
    })
    expect(effectivePrice(item(), NOW, [fixed, percent], ZONE)).toEqual({
      price: 150,
      discountId: 2,
    })
    // The same price from two discounts goes to the older one, so the report doesn't depend on the list's order
    const twin = discount({ id: 3, kind: DiscountKind.FIXED_PRICE, value: 150 })
    expect(effectivePrice(item(), NOW, [twin, fixed], ZONE).discountId).toBe(2)
  })

  it('applies a tag discount to an item with that tag', () => {
    const caffeine = discount({
      id: 5,
      value: 50,
      targets: [{ kind: DiscountTargetKind.ITEM_TAG, targetId: 3 }],
    })

    expect(effectivePrice(item(250, [3]), NOW, [caffeine], ZONE)).toEqual({
      price: 125,
      discountId: 5,
    })
    expect(effectivePrice(item(250, [1]), NOW, [caffeine], ZONE)).toEqual({
      price: 250,
      discountId: null,
    })
  })

  it('leaves a bundle that holds a tagged item at its list price', () => {
    const caffeine = discount({
      id: 5,
      value: 50,
      targets: [{ kind: DiscountTargetKind.ITEM_TAG, targetId: 3 }],
    })
    // The bundle's tags are those of its items, as the catalog shows them
    const bundle = {
      kind: 'itemGroup' as const,
      id: 7,
      listPrice: 400,
      tagIds: [1, 3],
    }

    expect(effectivePrice(bundle, NOW, [caffeine], ZONE)).toEqual({
      price: 400,
      discountId: null,
    })
  })

  it('matches an item target to items and a bundle target to bundles only', () => {
    const bundle = { kind: 'itemGroup' as const, id: 7, listPrice: 400 }
    const bundleTarget = discount({
      targets: [{ kind: DiscountTargetKind.ITEM_GROUP, targetId: 7 }],
    })

    expect(
      effectivePrice(bundle, NOW, [discount()], ZONE).discountId,
    ).toBeNull()
    expect(effectivePrice(item(), NOW, [bundleTarget], ZONE).discountId).toBe(
      null,
    )
    expect(effectivePrice(bundle, NOW, [bundleTarget], ZONE)).toEqual({
      price: 320,
      discountId: 1,
    })
  })

  it('ignores an ended window', () => {
    const ended = discount({ endsAt: new Date('2026-12-05T12:00:00Z') })
    const upcoming = discount({ startsAt: new Date('2026-12-05T12:00:01Z') })

    expect(effectivePrice(item(), NOW, [ended], ZONE)).toEqual({
      price: 250,
      discountId: null,
    })
    expect(effectivePrice(item(), NOW, [upcoming], ZONE).discountId).toBeNull()
    expect(runsAt(discount({ startsAt: NOW }), '2026-12-05T12:00:00Z')).toBe(
      true,
    )
  })

  it('ignores an inactive discount', () => {
    const inactive = discount({ isActive: false })

    expect(isDiscountRunning(inactive, NOW, ZONE)).toBe(false)
    expect(effectivePrice(item(), NOW, [inactive], ZONE)).toEqual({
      price: 250,
      discountId: null,
    })
  })

  it('applies a daily window across midnight', () => {
    // Every night from 22:00 to 02:00, from Friday 4 December 00:00 to Monday 7 December 00:00 in Berlin
    const happyHour = discount({
      startsAt: new Date('2026-12-03T23:00:00Z'),
      endsAt: new Date('2026-12-06T23:00:00Z'),
      dailyFrom: '22:00',
      dailyUntil: '02:00',
    })

    // 01:30 of Saturday belongs to the window that began on Friday at 22:00
    expect(
      effectivePrice(
        item(),
        new Date('2026-12-05T00:30:00Z'),
        [happyHour],
        ZONE,
      ),
    ).toEqual({ price: 200, discountId: 1 })
    expect(runsAt(happyHour, '2026-12-04T21:00:00Z')).toBe(true)
    expect(runsAt(happyHour, '2026-12-04T20:59:00Z')).toBe(false)
    expect(runsAt(happyHour, '2026-12-05T00:59:59Z')).toBe(true)
    expect(runsAt(happyHour, '2026-12-05T01:00:00Z')).toBe(false)
    expect(runsAt(happyHour, '2026-12-05T11:00:00Z')).toBe(false)
    // 01:30 of the first day: its evening was Thursday, before the start day
    expect(runsAt(happyHour, '2026-12-04T00:30:00Z')).toBe(false)
    // 01:30 of Monday lies after the end
    expect(runsAt(happyHour, '2026-12-07T00:30:00Z')).toBe(false)
  })

  it('starts a wrapping daily window at a start in the middle of the day', () => {
    // Every night from 22:00 to 02:00, from Friday 4 December 15:00 to Monday 7 December 00:00 in Berlin
    const happyHour = discount({
      startsAt: new Date('2026-12-04T14:00:00Z'),
      endsAt: new Date('2026-12-06T23:00:00Z'),
      dailyFrom: '22:00',
      dailyUntil: '02:00',
    })

    // 01:30 of Friday: the window of Thursday night lies before the start
    expect(runsAt(happyHour, '2026-12-04T00:30:00Z')).toBe(false)
    // 16:00 of Friday is after the start but outside the window
    expect(runsAt(happyHour, '2026-12-04T15:00:00Z')).toBe(false)
    // 22:00 of Friday opens the first night, which runs on past midnight into Saturday
    expect(runsAt(happyHour, '2026-12-04T21:00:00Z')).toBe(true)
    expect(runsAt(happyHour, '2026-12-05T00:30:00Z')).toBe(true)
    expect(runsAt(happyHour, '2026-12-05T01:00:00Z')).toBe(false)
  })

  it('runs all day with the same time twice in its daily window, from its start on', () => {
    // From Friday 4 December 10:00 in Berlin, every day from 18:00 to 18:00
    const allDay = discount({
      startsAt: new Date('2026-12-04T09:00:00Z'),
      endsAt: new Date('2026-12-06T23:00:00Z'),
      dailyFrom: '18:00',
      dailyUntil: '18:00',
    })

    expect(runsAt(allDay, '2026-12-04T08:30:00Z')).toBe(false)
    // 10:00 and 17:59 of the start day, before the window's time
    expect(runsAt(allDay, '2026-12-04T09:00:00Z')).toBe(true)
    expect(runsAt(allDay, '2026-12-04T16:59:00Z')).toBe(true)
    expect(runsAt(allDay, '2026-12-04T17:00:00Z')).toBe(true)
    expect(runsAt(allDay, '2026-12-05T12:00:00Z')).toBe(true)
  })

  it('opens a wrapping daily window at a start inside it', () => {
    // From Friday 4 December 23:30 in Berlin, inside the window of 22:00 to 02:00
    const happyHour = discount({
      startsAt: new Date('2026-12-04T22:30:00Z'),
      endsAt: new Date('2026-12-06T23:00:00Z'),
      dailyFrom: '22:00',
      dailyUntil: '02:00',
    })

    expect(runsAt(happyHour, '2026-12-04T22:00:00Z')).toBe(false)
    expect(runsAt(happyHour, '2026-12-04T22:30:00Z')).toBe(true)
    // 01:30 of Saturday belongs to the Friday night the discount started in
    expect(runsAt(happyHour, '2026-12-05T00:30:00Z')).toBe(true)
  })

  it('keeps the daily window across the DST change', () => {
    // 2026-10-25, the last Sunday of October: Berlin moves from UTC+2 to UTC+1 at 03:00, so 02:00 to 03:00 happens twice
    const lateNight = discount({
      startsAt: new Date('2026-10-19T22:00:00Z'),
      endsAt: new Date('2026-10-31T23:00:00Z'),
      dailyFrom: '22:00',
      dailyUntil: '03:00',
    })

    // 22:30 and 02:30 summer time
    expect(runsAt(lateNight, '2026-10-24T20:30:00Z')).toBe(true)
    expect(runsAt(lateNight, '2026-10-25T00:30:00Z')).toBe(true)
    // 02:30 and 02:59 winter time, the second time round: a window of five fixed hours would have ended at 01:00 UTC
    expect(runsAt(lateNight, '2026-10-25T01:30:00Z')).toBe(true)
    expect(runsAt(lateNight, '2026-10-25T01:59:00Z')).toBe(true)
    // 03:00 winter time
    expect(runsAt(lateNight, '2026-10-25T02:00:00Z')).toBe(false)
    // The evening after the change starts at 22:00 winter time
    expect(runsAt(lateNight, '2026-10-25T20:59:00Z')).toBe(false)
    expect(runsAt(lateNight, '2026-10-25T21:00:00Z')).toBe(true)
  })

  it('counts a time the clock skips in spring as outside', () => {
    // 2026-03-29: Berlin jumps from 02:00 to 03:00, so 02:00 to 02:30 never happens that night
    const skipped = discount({
      startsAt: new Date('2026-03-27T23:00:00Z'),
      endsAt: new Date('2026-03-31T22:00:00Z'),
      dailyFrom: '02:00',
      dailyUntil: '02:30',
    })

    expect(runsAt(skipped, '2026-03-29T00:59:00Z')).toBe(false)
    expect(runsAt(skipped, '2026-03-29T01:00:00Z')).toBe(false)
    expect(runsAt(skipped, '2026-03-29T01:29:00Z')).toBe(false)
    // 02:15 summer time of the next night
    expect(runsAt(skipped, '2026-03-30T00:15:00Z')).toBe(true)
  })

  it('applies a discount with one end of its daily window to nothing', () => {
    const halfWindow = discount({ dailyFrom: '22:00', dailyUntil: null })

    expect(isDiscountRunning(halfWindow, NOW, ZONE)).toBe(false)
  })
})

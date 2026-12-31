import { addDays } from 'date-fns'
import { TZDate } from '@date-fns/tz'
import {
  DiscountKind,
  DiscountTargetKind,
  type Discount,
  type DiscountTarget,
} from '../../admin/orders/discounts.schema'

export type ActiveDiscount = Pick<
  Discount,
  'id' | 'kind' | 'value' | 'dailyFrom' | 'dailyUntil' | 'isActive'
> & {
  startsAt: Date
  endsAt: Date
  targets: readonly DiscountTarget[]
}

// An item or a bundle of the catalog at its list price. Only an item carries tags for the discounts: a tag discount
// prices the items that carry the tag, never a bundle that holds one, so a bundle keeps the price it was put together
// for.
export type PricedEntry =
  | { kind: 'item'; id: number; listPrice: number; tagIds: readonly number[] }
  | { kind: 'itemGroup'; id: number; listPrice: number }

export interface EffectivePrice {
  price: number
  // Null when no discount lowers the price
  discountId: number | null
}

const minutesOfDay = (time: string) =>
  Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5))

// The calendar day as a comparable number, read in the zone the date carries
const dayNumber = (day: TZDate) =>
  day.getFullYear() * 10_000 + (day.getMonth() + 1) * 100 + day.getDate()

// The daily window is wall-clock time in the party's zone, so a night with a DST change keeps its hours: 02:30 that
// happens twice is inside both times, and a time the clock skips never comes up. A window whose end is not after its
// start wraps midnight, and the part after midnight belongs to the evening before, which must lie on or after the
// start's day, or 01:30 of the first day would open a window whose evening was never part of the discount.
const isInDailyWindow = (
  dailyFrom: string,
  dailyUntil: string,
  startsAt: Date,
  now: Date,
  timeZone: string,
) => {
  const zonedNow = new TZDate(now, timeZone)
  const minutes = zonedNow.getHours() * 60 + zonedNow.getMinutes()
  const from = minutesOfDay(dailyFrom)
  const until = minutesOfDay(dailyUntil)
  // The same time twice is all day, whatever the time: read as a wrapping window it would leave out the hours before
  // it on the start's day, whose evening before lies outside the discount
  if (from === until) {
    return true
  }
  if (until > from) {
    return from <= minutes && minutes < until
  }
  if (minutes >= from) {
    return true
  }
  if (minutes >= until) {
    return false
  }
  const evening = addDays(zonedNow, -1)
  return dayNumber(evening) >= dayNumber(new TZDate(startsAt, timeZone))
}

export const isDiscountRunning = (
  discount: Readonly<ActiveDiscount>,
  now: Date,
  timeZone: string,
): boolean => {
  if (!discount.isActive) {
    return false
  }
  if (now < discount.startsAt || now >= discount.endsAt) {
    return false
  }
  if (discount.dailyFrom === null && discount.dailyUntil === null) {
    return true
  }
  // A window with one end only is refused by the route; should one reach the database anyway, it applies to nothing
  // rather than all day.
  if (discount.dailyFrom === null || discount.dailyUntil === null) {
    return false
  }
  return isInDailyWindow(
    discount.dailyFrom,
    discount.dailyUntil,
    discount.startsAt,
    now,
    timeZone,
  )
}

// A bundle is matched by its own targets only, never by the items it holds or their tags; a tag matches items only.
export const isTargeted = (
  target: Readonly<DiscountTarget>,
  entry: Readonly<PricedEntry>,
): boolean => {
  switch (target.kind) {
    case DiscountTargetKind.ITEM:
      return entry.kind === 'item' && entry.id === target.targetId
    case DiscountTargetKind.ITEM_GROUP:
      return entry.kind === 'itemGroup' && entry.id === target.targetId
    case DiscountTargetKind.ITEM_TAG:
      return entry.kind === 'item' && entry.tagIds.includes(target.targetId)
    default: {
      const unknownKind: never = target.kind
      throw new Error(`Unhandled kind ${JSON.stringify(unknownKind)}`)
    }
  }
}

const discountedPrice = (
  discount: Readonly<ActiveDiscount>,
  listPrice: number,
) => {
  switch (discount.kind) {
    case DiscountKind.PERCENT:
      // The route keeps a percentage in 1..100; the floor keeps a stored value above it from paying out money.
      return Math.max(0, Math.round((listPrice * (100 - discount.value)) / 100))
    case DiscountKind.FIXED_PRICE:
      return discount.value
    default: {
      const unknownKind: never = discount.kind
      throw new Error(`Unhandled kind ${JSON.stringify(unknownKind)}`)
    }
  }
}

// The lowest price of the discounts running now that target the entry. A discount that doesn't lower the price (a
// fixed price at or above the list price) is not applied, and of two that reach the same price the one with the lower
// id wins, so the report doesn't depend on the order the discounts were read in.
const effectivePrice = (
  entry: Readonly<PricedEntry>,
  now: Date,
  discounts: readonly ActiveDiscount[],
  timeZone: string,
): EffectivePrice => {
  let best: EffectivePrice = { price: entry.listPrice, discountId: null }
  for (const discount of discounts) {
    if (
      !discount.targets.some((target) => isTargeted(target, entry)) ||
      !isDiscountRunning(discount, now, timeZone)
    ) {
      continue
    }
    const price = discountedPrice(discount, entry.listPrice)
    const isLower =
      price < best.price ||
      (price === best.price &&
        best.discountId !== null &&
        discount.id < best.discountId)
    if (isLower) {
      best = { price, discountId: discount.id }
    }
  }
  return best
}

export default effectivePrice

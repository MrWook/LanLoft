import { type Static, Type } from '@fastify/type-provider-typebox'
import { ORDER_PRICE_MAX, nameTypebox } from '../../general/orders/orderTypes'

// A percentage off the list price, or a fixed price in cents that replaces it
export enum DiscountKind {
  PERCENT = 'percent',
  FIXED_PRICE = 'fixedPrice',
}

// What a discount applies to: one item, one bundle, or every item with an item tag (a bundle never by its tags)
export enum DiscountTargetKind {
  ITEM = 'item',
  ITEM_GROUP = 'itemGroup',
  ITEM_TAG = 'itemTag',
}

// A wall-clock time in the party's zone, "HH:MM"
export const DISCOUNT_TIME_PATTERN = '^([01]\\d|2[0-3]):[0-5]\\d$'
export const DISCOUNT_PERCENT_MIN = 1
export const DISCOUNT_PERCENT_MAX = 100
export const DISCOUNT_MAX_TARGETS = 100

// The JSON type keeps a null a null: a union of a string and null would let AJV's coercion turn null into ''.
const dailyTimeTypebox = Type.Unsafe<string | null>({
  type: ['string', 'null'],
  pattern: DISCOUNT_TIME_PATTERN,
})

const discountTargetTypebox = Type.Object(
  {
    kind: Type.Enum(DiscountTargetKind),
    targetId: Type.Integer({ minimum: 1 }),
  },
  { additionalProperties: false },
)

// The value is a percentage for `percent` and cents for `fixedPrice`, so its range here is the wider one: the route
// refuses a percentage outside 1..100, an end before the start and a daily window with one end only (`discountInvalid`),
// which TypeBox can't tie to the other fields.
export const discountBodySchema = Type.Object(
  {
    name: nameTypebox,
    kind: Type.Enum(DiscountKind),
    value: Type.Integer({ minimum: 0, maximum: ORDER_PRICE_MAX }),
    startsAt: Type.String({ format: 'date-time' }),
    endsAt: Type.String({ format: 'date-time' }),
    dailyFrom: dailyTimeTypebox,
    dailyUntil: dailyTimeTypebox,
    isActive: Type.Boolean(),
    targets: Type.Array(discountTargetTypebox, {
      minItems: 1,
      maxItems: DISCOUNT_MAX_TARGETS,
    }),
  },
  { additionalProperties: false },
)

export const discountTypebox = Type.Object({
  id: Type.Integer(),
  ...discountBodySchema.properties,
})

export type DiscountTarget = Static<typeof discountTargetTypebox>
export type DiscountBody = Static<typeof discountBodySchema>
export type Discount = Static<typeof discountTypebox>

// A daily window needs both of its ends or neither.
export const isDailyWindowPaired = (
  discount: Pick<DiscountBody, 'dailyFrom' | 'dailyUntil'>,
): boolean => (discount.dailyFrom === null) === (discount.dailyUntil === null)

// A percentage lies in 1..100; a fixed price is any price the catalog allows, which the schema already checks.
export const isDiscountValueValid = (
  discount: Pick<DiscountBody, 'kind' | 'value'>,
): boolean => {
  switch (discount.kind) {
    case DiscountKind.PERCENT:
      return (
        discount.value >= DISCOUNT_PERCENT_MIN &&
        discount.value <= DISCOUNT_PERCENT_MAX
      )
    case DiscountKind.FIXED_PRICE:
      return true
    default: {
      const unknownKind: never = discount.kind
      throw new Error(`Unhandled kind ${JSON.stringify(unknownKind)}`)
    }
  }
}

export const discountsPayloadSchema = Type.Array(discountTypebox)

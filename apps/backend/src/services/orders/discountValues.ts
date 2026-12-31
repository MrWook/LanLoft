import {
  type DiscountBody,
  isDailyWindowPaired,
  isDiscountValueValid,
} from '@repo/shared/src/api/admin/orders/discounts.schema'
import type { DiscountValues } from '../../db/repository/Discounts'

// The values to store for a discount body, or null when the fields don't fit together: a percentage outside 1..100, an
// end not after the start or a daily window with one end only, which the schema can't check across fields.
export default function discountValues(
  body: Readonly<DiscountBody>,
): DiscountValues | null {
  const startsAt = new Date(body.startsAt)
  const endsAt = new Date(body.endsAt)
  if (
    !isDailyWindowPaired(body) ||
    !isDiscountValueValid(body) ||
    endsAt.getTime() <= startsAt.getTime()
  ) {
    return null
  }
  return { ...body, name: body.name.trim(), startsAt, endsAt }
}

import DiscountsRepository, {
  type DiscountValues,
} from '../../../src/db/repository/Discounts'
import discountsTable from '../../../src/db/schema/orders/discounts'
import {
  DiscountKind,
  DiscountTargetKind,
} from '@repo/shared/src/api/admin/orders/discounts.schema'

// 20 percent off item 1, all of December 2026, switched on
export const discountValues = (
  overrides: Partial<DiscountValues> = {},
): DiscountValues => ({
  name: 'Happy Hour',
  kind: DiscountKind.PERCENT,
  value: 20,
  startsAt: new Date('2026-12-01T00:00:00Z'),
  endsAt: new Date('2026-12-31T00:00:00Z'),
  dailyFrom: null,
  dailyUntil: null,
  isActive: true,
  targets: [{ kind: DiscountTargetKind.ITEM, targetId: 1 }],
  ...overrides,
})

class DiscountsTestRepository extends DiscountsRepository {
  async seedEntry(overrides: Partial<DiscountValues> = {}): Promise<number> {
    const { id } = await this.create(discountValues(overrides))
    return id
  }

  // The targets go with their discounts
  async deleteAll(): Promise<void> {
    // eslint-disable-next-line drizzle/enforce-delete-with-where
    await this.db.delete(discountsTable).execute()
  }
}

export default DiscountsTestRepository

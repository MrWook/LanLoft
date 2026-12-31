import type { MySql2Database } from 'drizzle-orm/mysql2'
import { and, asc, desc, eq, gt, inArray } from 'drizzle-orm'
import discountsTable from '../schema/orders/discounts'
import discountTargetsTable from '../schema/orders/discountTargets'
import type {
  Discount,
  DiscountBody,
  DiscountTarget,
} from '@repo/shared/src/api/admin/orders/discounts.schema'
import type { ActiveDiscount } from '@repo/shared/src/api/general/orders/effectivePrice'

type Transaction = Parameters<Parameters<MySql2Database['transaction']>[0]>[0]

// A discount as the routes hand it over, with its dates parsed
export type DiscountValues = Omit<DiscountBody, 'startsAt' | 'endsAt'> & {
  startsAt: Date
  endsAt: Date
}

// A discount that may still lower a price, with the name the catalog shows
export type CurrentDiscount = ActiveDiscount & Pick<Discount, 'name'>

type DiscountRow = typeof discountsTable.$inferSelect

// The same target twice would break the primary key, so a list that names one twice keeps it once.
const uniqueTargets = (
  targets: readonly DiscountTarget[],
): DiscountTarget[] => {
  const seen = new Set<string>()
  return targets.filter(({ kind, targetId }) => {
    const key = `${kind}:${targetId}`
    if (seen.has(key)) {
      return false
    }
    seen.add(key)
    return true
  })
}

class DiscountsRepository {
  constructor(protected db: MySql2Database) {}

  async findAll(): Promise<Discount[]> {
    const rows = await this.db
      .select()
      .from(discountsTable)
      .orderBy(desc(discountsTable.startsAt), desc(discountsTable.id))
    const targets = await this.targetsOf(rows.map(({ id }) => id))
    return rows.map((row) => ({
      ...row,
      startsAt: row.startsAt.toISOString(),
      endsAt: row.endsAt.toISOString(),
      targets: targets.get(row.id) ?? [],
    }))
  }

  // The switched-on discounts that have not ended yet: the ones running now and the ones still to come. Whether one
  // runs at a moment (its start and its daily window) is up to effectivePrice.
  async findCurrent(
    now: Date,
    db: MySql2Database | Transaction = this.db,
  ): Promise<CurrentDiscount[]> {
    const rows = await db
      .select()
      .from(discountsTable)
      .where(
        and(eq(discountsTable.isActive, true), gt(discountsTable.endsAt, now)),
      )
      .orderBy(asc(discountsTable.startsAt), asc(discountsTable.id))
    // Two reads, not one: a discount edited in between only mixes its old and new targets, and the expected
    // prices refuse an order priced from that mix.
    const targets = await this.targetsOf(
      rows.map(({ id }) => id),
      db,
    )
    return rows.map((row: DiscountRow) => ({
      ...row,
      targets: targets.get(row.id) ?? [],
    }))
  }

  async create(values: DiscountValues): Promise<{ id: number }> {
    return this.db.transaction(async (transaction) => {
      const { targets, ...discount } = values
      const [created] = await transaction
        .insert(discountsTable)
        .values(discount)
        .$returningId()
      await this.insertTargets(transaction, created.id, targets)
      return { id: created.id }
    })
  }

  // False for an unknown discount. The targets are replaced as a whole.
  async update(id: number, values: DiscountValues): Promise<boolean> {
    return this.db.transaction(async (transaction) => {
      const existing = await transaction
        .select({ id: discountsTable.id })
        .from(discountsTable)
        .where(eq(discountsTable.id, id))
        .for('update')
      if (existing.length === 0) {
        return false
      }
      const { targets, ...discount } = values
      await transaction
        .update(discountsTable)
        .set(discount)
        .where(eq(discountsTable.id, id))
      await transaction
        .delete(discountTargetsTable)
        .where(eq(discountTargetsTable.discountId, id))
      await this.insertTargets(transaction, id, targets)
      return true
    })
  }

  // The targets go by the foreign key; the order lines keep their prices and lose the reference (ON DELETE SET NULL).
  async remove(id: number): Promise<boolean> {
    const [result] = await this.db
      .delete(discountsTable)
      .where(eq(discountsTable.id, id))
    return result.affectedRows > 0
  }

  private async insertTargets(
    transaction: Transaction,
    discountId: number,
    targets: readonly DiscountTarget[],
  ): Promise<void> {
    const rows = uniqueTargets(targets).map((target) => ({
      ...target,
      discountId,
    }))
    if (rows.length > 0) {
      await transaction.insert(discountTargetsTable).values(rows)
    }
  }

  private async targetsOf(
    discountIds: readonly number[],
    db: MySql2Database | Transaction = this.db,
  ): Promise<Map<number, DiscountTarget[]>> {
    const byDiscount = new Map<number, DiscountTarget[]>()
    if (discountIds.length === 0) {
      return byDiscount
    }
    const rows = await db
      .select()
      .from(discountTargetsTable)
      .where(inArray(discountTargetsTable.discountId, [...discountIds]))
      .orderBy(
        asc(discountTargetsTable.kind),
        asc(discountTargetsTable.targetId),
      )
    for (const { discountId, kind, targetId } of rows) {
      const targets = byDiscount.get(discountId) ?? []
      targets.push({ kind, targetId })
      byDiscount.set(discountId, targets)
    }
    return byDiscount
  }
}

export default DiscountsRepository

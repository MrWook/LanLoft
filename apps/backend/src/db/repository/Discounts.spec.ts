import { readFileSync } from 'node:fs'
import path from 'node:path'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { sql } from 'drizzle-orm'
import {
  DiscountKind,
  DiscountTargetKind,
} from '@repo/shared/src/api/admin/orders/discounts.schema'
import DiscountsTestRepository, {
  discountValues,
} from '~/tests/db/repositories/DiscountsTest'
import OrderCatalogTestRepository from '~/tests/db/repositories/OrderCatalogTest'
import createIsolatedDatabase, {
  ISOLATED_DATABASE_TIMEOUT,
  type IsolatedDatabase,
} from '~/tests/setup/createIsolatedDatabase'

describe('DiscountsRepository', () => {
  // A database of its own: a discount here would lower the prices of the order specs on the shared one
  let drizzleSetup: IsolatedDatabase
  let repository: DiscountsTestRepository

  beforeAll(async () => {
    drizzleSetup = await createIsolatedDatabase()
    repository = new DiscountsTestRepository(drizzleSetup.db)
  }, ISOLATED_DATABASE_TIMEOUT)

  beforeEach(async () => {
    await repository.deleteAll()
  })

  afterAll(async () => {
    await repository.deleteAll()
    await drizzleSetup.stop()
  })

  it('creates a discount with targets', async () => {
    const { id } = await repository.create(
      discountValues({
        kind: DiscountKind.FIXED_PRICE,
        value: 150,
        dailyFrom: '22:00',
        dailyUntil: '02:00',
        targets: [
          { kind: DiscountTargetKind.ITEM_TAG, targetId: 3 },
          { kind: DiscountTargetKind.ITEM, targetId: 7 },
          // the same target twice is stored once
          { kind: DiscountTargetKind.ITEM, targetId: 7 },
          { kind: DiscountTargetKind.ITEM_GROUP, targetId: 7 },
        ],
      }),
    )

    expect(await repository.findAll()).toEqual([
      {
        id,
        name: 'Happy Hour',
        kind: DiscountKind.FIXED_PRICE,
        value: 150,
        startsAt: '2026-12-01T00:00:00.000Z',
        endsAt: '2026-12-31T00:00:00.000Z',
        dailyFrom: '22:00',
        dailyUntil: '02:00',
        isActive: true,
        targets: [
          { kind: DiscountTargetKind.ITEM, targetId: 7 },
          { kind: DiscountTargetKind.ITEM_GROUP, targetId: 7 },
          { kind: DiscountTargetKind.ITEM_TAG, targetId: 3 },
        ],
      },
    ])
  })

  it('lists the discounts by their start, the latest first', async () => {
    const early = await repository.seedEntry({
      name: 'Early',
      startsAt: new Date('2026-11-01T00:00:00Z'),
    })
    const late = await repository.seedEntry({ name: 'Late' })

    expect((await repository.findAll()).map(({ id }) => id)).toEqual([
      late,
      early,
    ])
  })

  it('replaces the values and the targets, and reports an unknown discount', async () => {
    const id = await repository.seedEntry()

    const isUpdated = await repository.update(
      id,
      discountValues({
        name: 'Night',
        value: 50,
        isActive: false,
        targets: [{ kind: DiscountTargetKind.ITEM_GROUP, targetId: 2 }],
      }),
    )
    const isUnknownUpdated = await repository.update(
      id + 1000,
      discountValues(),
    )

    expect(isUpdated).toBe(true)
    expect(isUnknownUpdated).toBe(false)
    expect(await repository.findAll()).toMatchObject([
      {
        id,
        name: 'Night',
        value: 50,
        isActive: false,
        targets: [{ kind: DiscountTargetKind.ITEM_GROUP, targetId: 2 }],
      },
    ])
  })

  it('removes a discount with its targets, and reports an unknown one', async () => {
    const id = await repository.seedEntry()

    const isRemoved = await repository.remove(id)
    const isUnknownRemoved = await repository.remove(id)

    expect(isRemoved).toBe(true)
    expect(isUnknownRemoved).toBe(false)
    expect(await repository.findAll()).toEqual([])
  })

  it('finds the switched-on discounts that have not ended, running or to come', async () => {
    const now = new Date('2026-12-10T12:00:00Z')
    const running = await repository.seedEntry({ name: 'Running' })
    const coming = await repository.seedEntry({
      name: 'Coming',
      startsAt: new Date('2026-12-20T00:00:00Z'),
    })
    await repository.seedEntry({
      name: 'Over',
      endsAt: new Date('2026-12-10T12:00:00Z'),
    })
    await repository.seedEntry({ name: 'Off', isActive: false })

    const current = await repository.findCurrent(now)

    expect(current.map(({ id }) => id).sort((a, b) => a - b)).toEqual([
      running,
      coming,
    ])
    expect(current.find(({ id }) => id === running)).toEqual({
      ...discountValues({ name: 'Running' }),
      id: running,
    })
  })

  describe('the migration that drops the targets of deleted items and bundles', () => {
    const MIGRATION = path.join(
      __dirname,
      '../migrations/20261229095119_discount_targets_orphans/migration.sql',
    )

    it('deletes the item and bundle targets whose item or bundle is gone and keeps every other target', async () => {
      const catalog = new OrderCatalogTestRepository(drizzleSetup.db)
      const itemId = await catalog.seedItem()
      const { id: bundleId } = await catalog.createBundle({
        name: 'Menu',
        description: '',
        price: 700,
        isActive: true,
        contents: [{ itemId, quantity: 1 }],
      })
      // The missing ids lie past every row the spec made, as the delete of an earlier version left them.
      const missingId = Math.max(itemId, bundleId) + 1000
      const discountId = await repository.seedEntry({
        targets: [
          { kind: DiscountTargetKind.ITEM, targetId: itemId },
          { kind: DiscountTargetKind.ITEM, targetId: missingId },
          { kind: DiscountTargetKind.ITEM_GROUP, targetId: bundleId },
          { kind: DiscountTargetKind.ITEM_GROUP, targetId: missingId },
          // A tag is no item or bundle, so the migration leaves it to the dialog, which drops an unknown one.
          { kind: DiscountTargetKind.ITEM_TAG, targetId: missingId },
        ],
      })

      const statements = readFileSync(MIGRATION, 'utf8')
        .split('--> statement-breakpoint')
        .map((statement) => statement.trim())
      for (const statement of statements) {
        await drizzleSetup.db.execute(sql.raw(statement))
      }

      const [discount] = await repository.findAll()
      expect(discount.id).toBe(discountId)
      expect(discount.targets).toEqual([
        { kind: DiscountTargetKind.ITEM, targetId: itemId },
        { kind: DiscountTargetKind.ITEM_GROUP, targetId: bundleId },
        { kind: DiscountTargetKind.ITEM_TAG, targetId: missingId },
      ])
      await repository.deleteAll()
      await catalog.deleteBundles([bundleId])
      await catalog.deleteItems([itemId])
    })
  })
})

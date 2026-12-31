import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import { asc, eq, inArray } from 'drizzle-orm'
import { randomUUID } from 'node:crypto'
import mysql, { type Pool } from 'mysql2/promise'
import { drizzle } from 'drizzle-orm/mysql2'
import OrderCatalogTestRepository from '~/tests/db/repositories/OrderCatalogTest'
import FilesTestRepository from '~/tests/db/repositories/FilesTest'
import DiscountsTestRepository, {
  discountValues,
} from '~/tests/db/repositories/DiscountsTest'
import {
  DiscountKind,
  DiscountTargetKind,
} from '@repo/shared/src/api/admin/orders/discounts.schema'
import createIsolatedDatabase, {
  ISOLATED_DATABASE_TIMEOUT,
  type IsolatedDatabase,
} from '~/tests/setup/createIsolatedDatabase'
import seedItemTags from '~/src/db/seeds/seedItemTags'
import itemTagsTable from '~/src/db/schema/orders/itemTags'
import { ITEM_TAGS } from '@repo/shared/src/api/general/orders/itemTags'
import getDrizzleClient, { DrizzleSetup } from '~/tests/setup/getDrizzleClient'
import ordersTable from '~/src/db/schema/orders/orders'
import itemTagAssociationsTable from '~/src/db/schema/orders/itemTagAssociations'
import discountTargetsTable from '~/src/db/schema/orders/discountTargets'
import OrderError from '~/src/services/orders/OrderError'
import { ErrorCodes } from '~/src/fastify/errors/customErrors'
import {
  ORDER_STOCK_MAX,
  PaymentMethodKind,
} from '@repo/shared/src/api/general/orders/orderTypes'
import type {
  OrderBundleBody,
  OrderItemBody,
  PaymentMethodBody,
} from '@repo/shared/src/api/admin/orders/orderCatalogAdmin.schema'

describe('OrderCatalogRepository', () => {
  let drizzleSetup: DrizzleSetup
  let repository: OrderCatalogTestRepository
  let filesRepository: FilesTestRepository
  let discountsRepository: DiscountsTestRepository

  // The specs share one database and run in parallel, so every test works with the rows it created, under names no
  // other test uses, and removes them again
  let itemIds: number[] = []
  let bundleIds: number[] = []
  let paymentMethodIds: number[] = []
  let orderIds: number[] = []
  let fileIds: number[] = []
  let discountIds: number[] = []

  const uniqueName = (prefix: string) => `${prefix} ${randomUUID()}`

  const seedItem = async (
    ...args: Parameters<OrderCatalogTestRepository['seedItem']>
  ) => {
    const id = await repository.seedItem(...args)
    itemIds.push(id)
    return id
  }

  const seedBundle = async (
    ...args: Parameters<OrderCatalogTestRepository['seedBundle']>
  ) => {
    const id = await repository.seedBundle(...args)
    bundleIds.push(id)
    return id
  }

  const seedPaymentMethod = async (
    ...args: Parameters<OrderCatalogTestRepository['seedPaymentMethod']>
  ) => {
    const id = await repository.seedPaymentMethod(...args)
    paymentMethodIds.push(id)
    return id
  }

  const seedFile = async () => {
    const file = await filesRepository.seedEntry({
      filePath: `/files/${randomUUID()}.png`,
    })
    fileIds.push(file.id)
    return file
  }

  // OrdersRepository places the real orders, the catalog only needs one that uses a payment method
  const seedOrder = async (paymentMethodId: number) => {
    const now = new Date()
    const [{ id }] = await drizzleSetup.db
      .insert(ordersTable)
      .values({ paymentMethodId, createdAt: now, statusChangedAt: now })
      .$returningId()
    orderIds.push(id)
    return id
  }

  // Ids that no item, bundle or payment method has anymore
  const goneItemId = async () => {
    const id = await repository.seedItem()
    await repository.deleteItems([id])
    return id
  }

  const goneBundleId = async () => {
    const id = await repository.seedBundle([])
    await repository.deleteBundles([id])
    return id
  }

  const gonePaymentMethodId = async () => {
    const id = await repository.seedPaymentMethod()
    await repository.deletePaymentMethods([id])
    return id
  }

  // The entries of a list among the given ids, in the order of the list
  const ownOf = <T extends { id: number }>(entries: T[], ids: number[]) =>
    entries.filter((entry) => ids.includes(entry.id))

  const ownIdsOf = (entries: { id: number }[], ids: number[]) =>
    ownOf(entries, ids).map(({ id }) => id)

  const expectOrderError = async (
    promise: Promise<unknown>,
    code: ErrorCodes,
  ) => {
    const error = await promise.then(
      () => null,
      (reason: unknown) => reason,
    )
    expect(error).toBeInstanceOf(OrderError)
    expect((error as OrderError).code).toBe(code)
  }

  const itemBody = (overrides?: Partial<OrderItemBody>): OrderItemBody => ({
    name: uniqueName('Cola'),
    description: 'Cold',
    price: 250,
    stock: 10,
    minStock: null,
    isActive: true,
    tagIds: [],
    ...overrides,
  })

  const bundleBody = (
    contents: OrderBundleBody['contents'],
    overrides?: Partial<OrderBundleBody>,
  ): OrderBundleBody => ({
    name: uniqueName('Menu'),
    description: 'Pizza and a drink',
    price: 700,
    isActive: true,
    contents,
    ...overrides,
  })

  beforeAll(async () => {
    drizzleSetup = await getDrizzleClient()
    repository = new OrderCatalogTestRepository(drizzleSetup.db)
    filesRepository = new FilesTestRepository(drizzleSetup.db)
    discountsRepository = new DiscountsTestRepository(drizzleSetup.db)
    await repository.seedItemTags()
  })

  afterEach(async () => {
    if (orderIds.length) {
      await drizzleSetup.db
        .delete(ordersTable)
        .where(inArray(ordersTable.id, orderIds))
        .execute()
    }
    await repository.deleteBundles(bundleIds)
    await repository.deleteItems(itemIds)
    await repository.deletePaymentMethods(paymentMethodIds)
    for (const id of fileIds) {
      await filesRepository.deleteEntry(id)
    }
    for (const id of discountIds) {
      await discountsRepository.remove(id)
    }
    discountIds = []
    itemIds = []
    bundleIds = []
    paymentMethodIds = []
    orderIds = []
    fileIds = []
  })

  afterAll(async () => {
    await drizzleSetup.stop()
  })

  describe('findOffer', () => {
    it('returns the discounted price and the running discounts', async () => {
      // The discounts target this test's own item and bundle only, as the other specs' rows share the database
      const now = new Date('2026-12-10T12:00:00.000Z')
      const itemId = await seedItem({ price: 250 })
      const otherItemId = await seedItem({ price: 300 })
      const bundleId = await seedBundle([{ itemId, quantity: 1 }], {
        price: 800,
      })
      const seedDiscount = async (
        overrides: Parameters<typeof discountValues>[0],
      ) => {
        const id = await discountsRepository.seedEntry(overrides)
        discountIds.push(id)
        return id
      }
      const running = await seedDiscount({
        kind: DiscountKind.PERCENT,
        value: 20,
        targets: [{ kind: DiscountTargetKind.ITEM, targetId: itemId }],
      })
      const coming = await seedDiscount({
        kind: DiscountKind.FIXED_PRICE,
        value: 600,
        startsAt: new Date('2026-12-20T00:00:00.000Z'),
        targets: [{ kind: DiscountTargetKind.ITEM_GROUP, targetId: bundleId }],
      })
      const ended = await seedDiscount({
        endsAt: new Date('2026-12-10T11:00:00.000Z'),
        targets: [{ kind: DiscountTargetKind.ITEM, targetId: otherItemId }],
      })
      const switchedOff = await seedDiscount({
        isActive: false,
        targets: [{ kind: DiscountTargetKind.ITEM, targetId: otherItemId }],
      })
      const goneId = await goneItemId()
      const unoffered = await seedDiscount({
        targets: [{ kind: DiscountTargetKind.ITEM, targetId: goneId }],
      })

      const offer = await repository.findOffer(now, 'UTC')

      // The offer is sorted by name, the items' names are random
      const prices = ownOf(offer.items, [itemId, otherItemId])
        .map(({ id, price, listPrice, discountId }) => ({
          id,
          price,
          listPrice,
          discountId,
        }))
        .sort((first, second) => first.id - second.id)
      expect(prices).toEqual([
        { id: itemId, price: 200, listPrice: 250, discountId: running },
        { id: otherItemId, price: 300, listPrice: 300, discountId: null },
      ])
      expect(ownOf(offer.bundles, [bundleId])).toEqual([
        expect.objectContaining({
          price: 800,
          listPrice: 800,
          discountId: null,
        }),
      ])
      expect(
        ownIdsOf(offer.discounts, [
          running,
          coming,
          ended,
          switchedOff,
          unoffered,
        ]),
      ).toEqual([running, coming])
      expect(ownOf(offer.discounts, [running])).toEqual([
        {
          ...discountValues({
            kind: DiscountKind.PERCENT,
            value: 20,
            targets: [{ kind: DiscountTargetKind.ITEM, targetId: itemId }],
          }),
          id: running,
          startsAt: '2026-12-01T00:00:00.000Z',
          endsAt: '2026-12-31T00:00:00.000Z',
        },
      ])
    })

    it('should offer the active items with their stock and image, not the inactive ones', async () => {
      const file = await seedFile()
      const name = uniqueName('Cola')
      const activeId = await seedItem({
        name,
        description: 'Cold',
        price: 250,
        stock: 5,
        imageId: file.id,
      })
      const inactiveId = await seedItem({ isActive: false })

      const { items } = await repository.findOffer(new Date(), 'UTC')

      expect(ownOf(items, [activeId, inactiveId])).toEqual([
        {
          id: activeId,
          name,
          description: 'Cold',
          price: 250,
          listPrice: 250,
          discountId: null,
          stock: 5,
          imagePath: file.filePath,
          tagIds: [],
        },
      ])
    })

    it('should return the tags in the offer', async () => {
      const { id: taggedId } = await repository.createItem(
        itemBody({ tagIds: [2] }),
      )
      itemIds.push(taggedId)
      const untaggedId = await seedItem()

      const { items } = await repository.findOffer(new Date(), 'UTC')

      const tagIdsOf = (id: number) =>
        items.find((item) => item.id === id)?.tagIds
      expect(tagIdsOf(taggedId)).toEqual([2])
      expect(tagIdsOf(untaggedId)).toEqual([])
    })

    it('should offer the active bundles with their contents and as many as the stock of their items allows, not the inactive ones', async () => {
      const itemName = uniqueName('Cola')
      const itemId = await seedItem({ name: itemName, stock: 5 })
      const name = uniqueName('Menu')
      const activeId = await seedBundle([{ itemId, quantity: 2 }], {
        name,
        description: 'Two drinks',
        price: 400,
      })
      const inactiveId = await seedBundle([{ itemId, quantity: 1 }], {
        isActive: false,
      })

      const { bundles } = await repository.findOffer(new Date(), 'UTC')

      expect(ownOf(bundles, [activeId, inactiveId])).toEqual([
        {
          id: activeId,
          name,
          description: 'Two drinks',
          price: 400,
          listPrice: 400,
          discountId: null,
          available: 2,
          imagePath: null,
          contents: [{ itemId, name: itemName, quantity: 2 }],
          tagIds: [],
        },
      ])
    })

    it("should work out a bundle's tags from its items", async () => {
      const { id: veganMilkId } = await repository.createItem(
        itemBody({ tagIds: [2, 11] }),
      )
      itemIds.push(veganMilkId)
      const { id: vegetarianId } = await repository.createItem(
        itemBody({ tagIds: [1] }),
      )
      itemIds.push(vegetarianId)
      const bundleId = await seedBundle([
        { itemId: veganMilkId, quantity: 1 },
        { itemId: vegetarianId, quantity: 1 },
      ])

      const { bundles } = await repository.findOffer(new Date(), 'UTC')

      expect(bundles.find((bundle) => bundle.id === bundleId)?.tagIds).toEqual([
        1, 11,
      ])
    })

    it('should count the tags of an item that is switched off in its bundle', async () => {
      const { id: itemId } = await repository.createItem(
        itemBody({ isActive: false, tagIds: [3] }),
      )
      itemIds.push(itemId)
      const bundleId = await seedBundle([{ itemId, quantity: 1 }])

      const { bundles } = await repository.findOffer(new Date(), 'UTC')

      expect(bundles.find((bundle) => bundle.id === bundleId)?.tagIds).toEqual([
        3,
      ])
    })

    it('should offer an active bundle whatever its items are switched to, without a limit when they have none', async () => {
      const inactiveItemId = await seedItem({ isActive: false, stock: 3 })
      const unlimitedItemId = await seedItem({ stock: null })
      const limitedId = await seedBundle([
        { itemId: inactiveItemId, quantity: 1 },
      ])
      const unlimitedId = await seedBundle([
        { itemId: unlimitedItemId, quantity: 4 },
      ])

      const { bundles } = await repository.findOffer(new Date(), 'UTC')

      const available = Object.fromEntries(
        ownOf(bundles, [limitedId, unlimitedId]).map((bundle) => [
          bundle.id,
          bundle.available,
        ]),
      )
      expect(available).toEqual({ [limitedId]: 3, [unlimitedId]: null })
    })

    it('should offer the active payment methods, not the inactive ones', async () => {
      const name = uniqueName('Bar')
      const activeId = await seedPaymentMethod({ name })
      const inactiveId = await seedPaymentMethod({ isActive: false })

      const { paymentMethods } = await repository.findOffer(new Date(), 'UTC')

      expect(ownOf(paymentMethods, [activeId, inactiveId])).toEqual([
        { id: activeId, name, kind: PaymentMethodKind.MANUAL },
      ])
    })

    it('should offer the kind of a payment method, manual unless it was set', async () => {
      const manualId = await seedPaymentMethod()
      const balanceId = await seedPaymentMethod({
        kind: PaymentMethodKind.BALANCE,
      })

      const { paymentMethods } = await repository.findOffer(new Date(), 'UTC')

      expect(
        Object.fromEntries(
          ownOf(paymentMethods, [manualId, balanceId]).map((method) => [
            method.id,
            method.kind,
          ]),
        ),
      ).toEqual({
        [manualId]: PaymentMethodKind.MANUAL,
        [balanceId]: PaymentMethodKind.BALANCE,
      })
    })

    it('should sort the items, bundles and payment methods by name, then by id', async () => {
      const prefix = randomUUID()
      const itemB = await seedItem({ name: `${prefix} B` })
      const itemA = await seedItem({ name: `${prefix} A` })
      const otherItemA = await seedItem({ name: `${prefix} A` })
      const contents = [{ itemId: itemA, quantity: 1 }]
      const bundleB = await seedBundle(contents, { name: `${prefix} B` })
      const bundleA = await seedBundle(contents, { name: `${prefix} A` })
      const otherBundleA = await seedBundle(contents, { name: `${prefix} A` })
      const methodB = await seedPaymentMethod({ name: `${prefix} B` })
      const methodA = await seedPaymentMethod({ name: `${prefix} A` })
      const otherMethodA = await seedPaymentMethod({ name: `${prefix} A` })

      for (const catalog of [
        await repository.findOffer(new Date(), 'UTC'),
        await repository.findAll(),
      ]) {
        expect(ownIdsOf(catalog.items, itemIds)).toEqual([
          itemA,
          otherItemA,
          itemB,
        ])
        expect(ownIdsOf(catalog.bundles, bundleIds)).toEqual([
          bundleA,
          otherBundleA,
          bundleB,
        ])
        expect(ownIdsOf(catalog.paymentMethods, paymentMethodIds)).toEqual([
          methodA,
          otherMethodA,
          methodB,
        ])
      }
    })
  })

  describe('findAll', () => {
    it('should hold the inactive items, bundles and payment methods with their flag', async () => {
      const file = await seedFile()
      const itemName = uniqueName('Cola')
      const itemId = await seedItem({
        name: itemName,
        description: 'Cold',
        price: 250,
        stock: 0,
        isActive: false,
        imageId: file.id,
      })
      const bundleName = uniqueName('Menu')
      const bundleId = await seedBundle([{ itemId, quantity: 3 }], {
        name: bundleName,
        description: 'Three drinks',
        price: 600,
        isActive: false,
      })
      const methodName = uniqueName('Bar')
      const methodId = await seedPaymentMethod({
        name: methodName,
        isActive: false,
        kind: PaymentMethodKind.BALANCE,
      })

      const catalog = await repository.findAll()

      expect(ownOf(catalog.items, [itemId])).toEqual([
        {
          id: itemId,
          name: itemName,
          description: 'Cold',
          price: 250,
          stock: 0,
          minStock: null,
          restockAlertedAt: null,
          imagePath: file.filePath,
          isActive: false,
          tagIds: [],
        },
      ])
      // only the offer works out how many bundles are available
      expect(ownOf(catalog.bundles, [bundleId])).toEqual([
        {
          id: bundleId,
          name: bundleName,
          description: 'Three drinks',
          price: 600,
          imagePath: null,
          isActive: false,
          contents: [{ itemId, name: itemName, quantity: 3 }],
        },
      ])
      expect(ownOf(catalog.paymentMethods, [methodId])).toEqual([
        {
          id: methodId,
          name: methodName,
          isActive: false,
          kind: PaymentMethodKind.BALANCE,
        },
      ])
    })
  })

  describe('createItem and updateItem', () => {
    it('should store a stock of 0 as sold out and no stock as unlimited', async () => {
      const soldOut = itemBody({ stock: 0 })
      const { id: soldOutId } = await repository.createItem(soldOut)
      itemIds.push(soldOutId)
      const { id: unlimitedId } = await repository.createItem(
        itemBody({ stock: null }),
      )
      itemIds.push(unlimitedId)

      expect(await repository.findItemStock(soldOutId)).toBe(0)
      expect(await repository.findItemStock(unlimitedId)).toBeNull()
      const { items } = await repository.findAll()
      expect(ownOf(items, [soldOutId])).toEqual([
        { id: soldOutId, ...soldOut, restockAlertedAt: null, imagePath: null },
      ])
    })

    it('should change every field of the item', async () => {
      const { id } = await repository.createItem(itemBody())
      itemIds.push(id)
      const changed: OrderItemBody = {
        name: uniqueName('Fanta'),
        description: 'Orange',
        price: 300,
        stock: 0,
        minStock: 4,
        isActive: false,
        tagIds: [3],
      }

      expect(await repository.updateItem(id, changed, 10)).toBe(true)

      const { items } = await repository.findAll()
      expect(ownOf(items, [id])).toEqual([
        { id, ...changed, restockAlertedAt: null, imagePath: null },
      ])
    })

    describe('the tags', () => {
      const tagsOf = async (id: number) =>
        ownOf((await repository.findAll()).items, [id])[0].tagIds

      it('should create an item with its tags, ascending', async () => {
        const { id } = await repository.createItem(
          itemBody({ tagIds: [11, 2] }),
        )
        itemIds.push(id)

        expect(await tagsOf(id)).toEqual([2, 11])
      })

      it('should replace the tags on an edit', async () => {
        const { id } = await repository.createItem(itemBody({ tagIds: [1, 3] }))
        itemIds.push(id)

        await repository.updateItem(id, itemBody({ tagIds: [5] }), 10)

        expect(await tagsOf(id)).toEqual([5])
      })

      it('should keep the tags when an edit sends them as loaded', async () => {
        const { id } = await repository.createItem(itemBody({ tagIds: [1] }))
        itemIds.push(id)

        await repository.updateItem(
          id,
          itemBody({ name: uniqueName('Fanta'), tagIds: [1] }),
          10,
        )

        expect(await tagsOf(id)).toEqual([1])
      })

      it('should clear the tags on an edit with none', async () => {
        const { id } = await repository.createItem(itemBody({ tagIds: [1] }))
        itemIds.push(id)

        await repository.updateItem(id, itemBody({ tagIds: [] }), 10)

        expect(await tagsOf(id)).toEqual([])
      })

      it('should leave the tags as they were when the edit is refused', async () => {
        const { id } = await repository.createItem(
          itemBody({ stock: 10, tagIds: [1] }),
        )
        itemIds.push(id)
        await repository.restock(id, 4)

        await expectOrderError(
          repository.updateItem(id, itemBody({ stock: 20, tagIds: [5] }), 10),
          ErrorCodes.orderItemStockChanged,
        )

        expect(await tagsOf(id)).toEqual([1])
      })
    })

    describe('the restock flag', () => {
      const alertedAt = new Date('2026-11-21T12:00:00.000Z')

      const flagged = async (stock: number, minStock: number | null) =>
        await seedItem({ stock, minStock, restockAlertedAt: alertedAt })

      it('should clear the flag when the stock reaches the minimum', async () => {
        const id = await flagged(5, 10)

        await repository.updateItem(
          id,
          itemBody({ stock: 10, minStock: 10 }),
          5,
        )

        expect(await repository.findRestockAlertedAt(id)).toBeNull()
      })

      it('should keep the flag while the stock stays below the same minimum', async () => {
        const id = await flagged(5, 10)

        await repository.updateItem(id, itemBody({ stock: 7, minStock: 10 }), 5)

        expect(await repository.findRestockAlertedAt(id)).toEqual(alertedAt)
      })

      it('should clear the flag when the minimum changes or goes', async () => {
        const changedId = await flagged(5, 10)
        const removedId = await flagged(5, 10)

        await repository.updateItem(
          changedId,
          itemBody({ stock: 5, minStock: 8 }),
          5,
        )
        await repository.updateItem(
          removedId,
          itemBody({ stock: 5, minStock: null }),
          5,
        )

        expect(await repository.findRestockAlertedAt(changedId)).toBeNull()
        expect(await repository.findRestockAlertedAt(removedId)).toBeNull()
      })

      it('should clear the flag when the stock becomes unlimited', async () => {
        const id = await flagged(5, 10)

        await repository.updateItem(
          id,
          itemBody({ stock: null, minStock: 10 }),
          5,
        )

        expect(await repository.findRestockAlertedAt(id)).toBeNull()
      })
    })

    describe('the stock the form was loaded with', () => {
      it('should keep the current stock when the stock is left as loaded', async () => {
        const id = await seedItem({ stock: 10, minStock: 5 })
        await repository.restock(id, 4)

        await repository.updateItem(
          id,
          itemBody({ price: 300, stock: 10, minStock: 5 }),
          10,
        )

        expect(await repository.findItemStock(id)).toBe(14)
        const { items } = await repository.findAll()
        expect(ownOf(items, [id])[0].price).toBe(300)
      })

      it('should refuse a changed stock once the stock moved and change nothing', async () => {
        const id = await seedItem({ stock: 10, minStock: 5 })
        await repository.restock(id, 4)

        await expectOrderError(
          repository.updateItem(
            id,
            itemBody({ price: 300, stock: 20, minStock: 5 }),
            10,
          ),
          ErrorCodes.orderItemStockChanged,
        )

        expect(await repository.findItemStock(id)).toBe(14)
        const { items } = await repository.findAll()
        expect(ownOf(items, [id])[0].price).toBe(250)
      })

      it('should write a changed stock while the stock is still the loaded one', async () => {
        const id = await seedItem({ stock: 10, minStock: 5 })

        await repository.updateItem(
          id,
          itemBody({ stock: 20, minStock: 5 }),
          10,
        )

        expect(await repository.findItemStock(id)).toBe(20)
      })

      it('should keep the flag while the kept stock is still short of the same minimum', async () => {
        const alertedAt = new Date('2026-11-21T12:00:00.000Z')
        const id = await seedItem({
          stock: 2,
          minStock: 5,
          restockAlertedAt: alertedAt,
        })

        await repository.updateItem(id, itemBody({ stock: 8, minStock: 5 }), 8)

        expect(await repository.findItemStock(id)).toBe(2)
        expect(await repository.findRestockAlertedAt(id)).toEqual(alertedAt)
      })
    })

    it('should resolve false for an item that does not exist', async () => {
      expect(await repository.updateItem(999999, itemBody(), 10)).toBe(false)
    })
  })

  describe('findShortItems', () => {
    it('should list only the items below their minimum, sorted by name', async () => {
      const alertedAt = new Date('2026-11-21T12:00:00.000Z')
      const prefix = uniqueName('Short')
      const secondId = await seedItem({
        name: `${prefix} B`,
        stock: 1,
        minStock: 5,
        restockAlertedAt: alertedAt,
      })
      const firstId = await seedItem({
        name: `${prefix} A`,
        stock: 0,
        minStock: 2,
      })
      const atMinimumId = await seedItem({ stock: 5, minStock: 5 })
      const withoutMinimumId = await seedItem({ stock: 0, minStock: null })
      const unlimitedId = await seedItem({ stock: null, minStock: 5 })

      const short = await repository.findShortItems()

      expect(
        ownOf(short, [
          secondId,
          firstId,
          atMinimumId,
          withoutMinimumId,
          unlimitedId,
        ]),
      ).toEqual([
        {
          id: firstId,
          name: `${prefix} A`,
          stock: 0,
          minStock: 2,
          restockAlertedAt: null,
        },
        {
          id: secondId,
          name: `${prefix} B`,
          stock: 1,
          minStock: 5,
          restockAlertedAt: alertedAt,
        },
      ])
    })
  })

  describe('restock', () => {
    const alertedAt = new Date('2026-11-21T12:00:00.000Z')

    it('should add to the stock and resolve the new stock', async () => {
      const id = await seedItem({ stock: 2, minStock: 20 })

      expect(await repository.restock(id, 5)).toBe(7)
      expect(await repository.findItemStock(id)).toBe(7)
    })

    it('should clear the flag at or above the minimum', async () => {
      const id = await seedItem({
        stock: 2,
        minStock: 10,
        restockAlertedAt: alertedAt,
      })

      expect(await repository.restock(id, 8)).toBe(10)

      expect(await repository.findRestockAlertedAt(id)).toBeNull()
    })

    it('should keep the flag below the minimum', async () => {
      const id = await seedItem({
        stock: 2,
        minStock: 10,
        restockAlertedAt: alertedAt,
      })

      expect(await repository.restock(id, 3)).toBe(5)

      expect(await repository.findRestockAlertedAt(id)).toEqual(alertedAt)
    })

    it('should keep the flag while the restock leaves the item short even if the quantity counted twice would not', async () => {
      const id = await seedItem({
        stock: 2,
        minStock: 10,
        restockAlertedAt: alertedAt,
      })

      expect(await repository.restock(id, 5)).toBe(7)

      expect(await repository.findRestockAlertedAt(id)).toEqual(alertedAt)
    })

    it('should resolve null for an unlimited item and one that does not exist', async () => {
      const unlimitedId = await seedItem({ stock: null })

      expect(await repository.restock(unlimitedId, 5)).toBeNull()
      expect(await repository.findItemStock(unlimitedId)).toBeNull()
      expect(await repository.restock(2147483647, 5)).toBeNull()
    })

    it('should refuse a restock past the maximum stock and change nothing', async () => {
      const id = await seedItem({ stock: ORDER_STOCK_MAX - 4 })

      await expectOrderError(
        repository.restock(id, 5),
        ErrorCodes.orderStockTooHigh,
      )
      expect(await repository.findItemStock(id)).toBe(ORDER_STOCK_MAX - 4)

      expect(await repository.restock(id, 4)).toBe(ORDER_STOCK_MAX)
    })
  })

  describe('removeItem and removeBundle', () => {
    it('should refuse to remove an item a bundle holds, and remove it with its image once the bundle is gone', async () => {
      const file = await seedFile()
      const itemId = await seedItem({ imageId: file.id })
      const bundleId = await seedBundle([{ itemId, quantity: 1 }])

      await expectOrderError(
        repository.removeItem(itemId),
        ErrorCodes.orderItemInBundle,
      )
      expect(ownOf((await repository.findAll()).items, [itemId])).toHaveLength(
        1,
      )

      expect(await repository.removeBundle(bundleId)).toEqual({
        imageId: null,
        imagePath: null,
      })
      expect(await repository.removeItem(itemId)).toEqual({
        imageId: file.id,
        imagePath: file.filePath,
      })
      expect(ownOf((await repository.findAll()).items, [itemId])).toEqual([])
    })

    it('should remove a tagged item with its tags', async () => {
      const { id } = await repository.createItem(itemBody({ tagIds: [1, 2] }))
      itemIds.push(id)

      await repository.removeItem(id)

      const rows = await drizzleSetup.db
        .select()
        .from(itemTagAssociationsTable)
        .where(eq(itemTagAssociationsTable.itemId, id))
      expect(rows).toEqual([])
    })

    it('should remove the discount targets of the removed item and bundle and keep the others', async () => {
      const itemId = await seedItem()
      const otherItemId = await seedItem()
      const bundleId = await seedBundle([{ itemId: otherItemId, quantity: 1 }])
      const otherBundleId = await seedBundle([
        { itemId: otherItemId, quantity: 1 },
      ])
      const discountId = await discountsRepository.seedEntry({
        targets: [
          { kind: DiscountTargetKind.ITEM, targetId: itemId },
          { kind: DiscountTargetKind.ITEM, targetId: otherItemId },
          { kind: DiscountTargetKind.ITEM_GROUP, targetId: bundleId },
          { kind: DiscountTargetKind.ITEM_GROUP, targetId: otherBundleId },
          // a tag with the bundle's id, which only the kind tells apart
          { kind: DiscountTargetKind.ITEM_TAG, targetId: bundleId },
        ],
      })
      discountIds.push(discountId)

      await repository.removeItem(itemId)
      await repository.removeBundle(bundleId)

      const targets = await drizzleSetup.db
        .select({
          kind: discountTargetsTable.kind,
          targetId: discountTargetsTable.targetId,
        })
        .from(discountTargetsTable)
        .where(eq(discountTargetsTable.discountId, discountId))
      expect(targets).toHaveLength(3)
      expect(targets).toEqual(
        expect.arrayContaining([
          { kind: DiscountTargetKind.ITEM, targetId: otherItemId },
          { kind: DiscountTargetKind.ITEM_GROUP, targetId: otherBundleId },
          { kind: DiscountTargetKind.ITEM_TAG, targetId: bundleId },
        ]) as unknown,
      )
    })

    it('should resolve null for an item or bundle that does not exist', async () => {
      expect(await repository.removeItem(999999)).toBeNull()
      expect(await repository.removeBundle(999999)).toBeNull()
    })
  })

  describe('createBundle and updateBundle', () => {
    it('should merge the contents of the same item by adding up their quantities', async () => {
      const itemName = uniqueName('Cola')
      const itemId = await seedItem({ name: itemName })
      const body = bundleBody([
        { itemId, quantity: 1 },
        { itemId, quantity: 2 },
      ])

      const { id } = await repository.createBundle(body)
      bundleIds.push(id)

      const { bundles } = await repository.findAll()
      expect(ownOf(bundles, [id])).toEqual([
        {
          id,
          name: body.name,
          description: body.description,
          price: body.price,
          imagePath: null,
          isActive: true,
          contents: [{ itemId, name: itemName, quantity: 3 }],
        },
      ])
    })

    it('should refuse a bundle with an item that does not exist and store nothing', async () => {
      const itemId = await seedItem()
      const goneId = await goneItemId()
      const body = bundleBody([
        { itemId, quantity: 1 },
        { itemId: goneId, quantity: 1 },
      ])

      await expectOrderError(repository.createBundle(body), ErrorCodes.notFound)

      const { bundles } = await repository.findAll()
      expect(bundles.map((bundle) => bundle.name)).not.toContain(body.name)
    })

    it('should refuse contents of the same item that add up to more than one content allows and store nothing', async () => {
      const itemId = await seedItem()
      const body = bundleBody([
        { itemId, quantity: 15 },
        { itemId, quantity: 10 },
      ])

      await expectOrderError(
        repository.createBundle(body),
        ErrorCodes.orderBundleContentTooLarge,
      )

      const { bundles } = await repository.findAll()
      expect(bundles.map((bundle) => bundle.name)).not.toContain(body.name)
    })

    it('should change every field of the bundle and replace its contents', async () => {
      const oldItemId = await seedItem()
      const newItemName = uniqueName('Pizza')
      const newItemId = await seedItem({ name: newItemName })
      const { id } = await repository.createBundle(
        bundleBody([{ itemId: oldItemId, quantity: 1 }]),
      )
      bundleIds.push(id)
      const changed = bundleBody([{ itemId: newItemId, quantity: 2 }], {
        description: 'Two slices',
        price: 900,
        isActive: false,
      })

      expect(await repository.updateBundle(id, changed)).toBe(true)

      const { bundles } = await repository.findAll()
      expect(ownOf(bundles, [id])).toEqual([
        {
          id,
          name: changed.name,
          description: 'Two slices',
          price: 900,
          imagePath: null,
          isActive: false,
          contents: [{ itemId: newItemId, name: newItemName, quantity: 2 }],
        },
      ])
    })

    it('should refuse to change a bundle to an item that does not exist and keep it as it was', async () => {
      const itemName = uniqueName('Cola')
      const itemId = await seedItem({ name: itemName })
      const body = bundleBody([{ itemId, quantity: 1 }])
      const { id } = await repository.createBundle(body)
      bundleIds.push(id)
      const goneId = await goneItemId()

      await expectOrderError(
        repository.updateBundle(
          id,
          bundleBody([{ itemId: goneId, quantity: 1 }]),
        ),
        ErrorCodes.notFound,
      )

      const { bundles } = await repository.findAll()
      expect(ownOf(bundles, [id])).toEqual([
        expect.objectContaining({
          name: body.name,
          contents: [{ itemId, name: itemName, quantity: 1 }],
        }),
      ])
    })

    it('should resolve false for a bundle that does not exist', async () => {
      const itemId = await seedItem()

      expect(
        await repository.updateBundle(
          999999,
          bundleBody([{ itemId, quantity: 1 }]),
        ),
      ).toBe(false)
    })
  })

  describe('payment methods', () => {
    it('should create and change a payment method', async () => {
      const { id } = await repository.createPaymentMethod({
        name: uniqueName('Bar'),
        isActive: true,
        kind: PaymentMethodKind.MANUAL,
      })
      paymentMethodIds.push(id)
      const changed = {
        name: uniqueName('Guthaben'),
        isActive: false,
        kind: PaymentMethodKind.BALANCE,
      }

      expect(await repository.updatePaymentMethod(id, changed)).toBe(true)
      expect(await repository.updatePaymentMethod(999999, changed)).toBe(false)

      const { paymentMethods } = await repository.findAll()
      expect(ownOf(paymentMethods, [id])).toEqual([{ id, ...changed }])
    })

    it('should store the kind a payment method is created with, also the balance', async () => {
      const { id } = await repository.createPaymentMethod({
        name: uniqueName('Guthaben'),
        isActive: true,
        kind: PaymentMethodKind.BALANCE,
      })
      paymentMethodIds.push(id)

      const offer = await repository.findOffer(new Date(), 'UTC')
      const { paymentMethods } = await repository.findAll()
      expect(ownOf(offer.paymentMethods, [id])).toEqual([
        expect.objectContaining({ id, kind: PaymentMethodKind.BALANCE }),
      ])
      expect(ownOf(paymentMethods, [id])).toEqual([
        expect.objectContaining({ id, kind: PaymentMethodKind.BALANCE }),
      ])
    })

    it('should refuse to remove a payment method that an order uses and keep it', async () => {
      const id = await seedPaymentMethod()
      await seedOrder(id)

      await expectOrderError(
        repository.removePaymentMethod(id),
        ErrorCodes.orderPaymentMethodInUse,
      )

      const { paymentMethods } = await repository.findAll()
      expect(ownOf(paymentMethods, [id])).toHaveLength(1)
    })

    it('should remove a payment method that no order uses', async () => {
      const id = await seedPaymentMethod()

      expect(await repository.removePaymentMethod(id)).toBe(true)
      expect(await repository.removePaymentMethod(id)).toBe(false)

      const { paymentMethods } = await repository.findAll()
      expect(ownOf(paymentMethods, [id])).toEqual([])
    })
  })

  // A body may carry more keys than its schema names; an image is set only through setImage, and an id never changes
  describe('the keys of a body besides its fields', () => {
    it('should ignore an image and an id on creating and changing an item', async () => {
      const file = await seedFile()
      const otherId = await goneItemId()
      itemIds.push(otherId)
      const extra = { imageId: file.id, id: otherId }

      const { id } = await repository.createItem({
        ...itemBody(),
        ...extra,
      })
      itemIds.push(id)
      expect(id).not.toBe(otherId)
      expect(await repository.findImage('items', id)).toEqual({
        imageId: null,
        imagePath: null,
      })

      expect(
        await repository.updateItem(
          id,
          {
            ...itemBody(),
            ...extra,
          },
          10,
        ),
      ).toBe(true)
      expect(await repository.findImage('items', id)).toEqual({
        imageId: null,
        imagePath: null,
      })
      expect(await repository.findImage('items', otherId)).toBeNull()
    })

    it('should ignore an image and an id on creating and changing a bundle', async () => {
      const file = await seedFile()
      const itemId = await seedItem()
      const otherId = await goneBundleId()
      bundleIds.push(otherId)
      const extra = { imageId: file.id, id: otherId }

      const { id } = await repository.createBundle({
        ...bundleBody([{ itemId, quantity: 1 }]),
        ...extra,
      })
      bundleIds.push(id)
      expect(id).not.toBe(otherId)
      expect(await repository.findImage('bundles', id)).toEqual({
        imageId: null,
        imagePath: null,
      })

      expect(
        await repository.updateBundle(id, {
          ...bundleBody([{ itemId, quantity: 2 }]),
          ...extra,
        }),
      ).toBe(true)
      expect(await repository.findImage('bundles', id)).toEqual({
        imageId: null,
        imagePath: null,
      })
      expect(await repository.findImage('bundles', otherId)).toBeNull()
    })

    it('should ignore an id on creating and changing a payment method', async () => {
      const otherId = await gonePaymentMethodId()
      paymentMethodIds.push(otherId)

      const { id } = await repository.createPaymentMethod({
        name: uniqueName('Bar'),
        isActive: true,
        kind: PaymentMethodKind.MANUAL,
        id: otherId,
      } as PaymentMethodBody)
      paymentMethodIds.push(id)
      expect(id).not.toBe(otherId)

      expect(
        await repository.updatePaymentMethod(id, {
          name: uniqueName('Karte'),
          isActive: true,
          kind: PaymentMethodKind.MANUAL,
          id: otherId,
        } as PaymentMethodBody),
      ).toBe(true)
      const { paymentMethods } = await repository.findAll()
      expect(ownIdsOf(paymentMethods, [id, otherId])).toEqual([id])
    })
  })

  describe('findImage and swapImage', () => {
    it('should set, find and clear the image of an item, resolving the one it replaced', async () => {
      const file = await seedFile()
      const id = await seedItem()

      expect(await repository.swapImage('items', id, file.id)).toEqual({
        imageId: null,
        imagePath: null,
      })
      expect(await repository.findImage('items', id)).toEqual({
        imageId: file.id,
        imagePath: file.filePath,
      })

      expect(await repository.swapImage('items', id, null)).toEqual({
        imageId: file.id,
        imagePath: file.filePath,
      })
      expect(await repository.findImage('items', id)).toEqual({
        imageId: null,
        imagePath: null,
      })
    })

    it('should set the image of a bundle, which removing the bundle resolves', async () => {
      const file = await seedFile()
      const itemId = await seedItem()
      const id = await seedBundle([{ itemId, quantity: 1 }])

      await repository.swapImage('bundles', id, file.id)

      expect(await repository.findImage('bundles', id)).toEqual({
        imageId: file.id,
        imagePath: file.filePath,
      })
      expect(await repository.removeBundle(id)).toEqual({
        imageId: file.id,
        imagePath: file.filePath,
      })
    })

    it('should resolve null for an item or bundle that does not exist', async () => {
      expect(await repository.findImage('items', 999999)).toBeNull()
      expect(await repository.findImage('bundles', 999999)).toBeNull()
    })

    it('should resolve null for an item or bundle that does not exist, and set nothing', async () => {
      const file = await seedFile()
      const itemId = await seedItem()

      expect(await repository.swapImage('items', 999999, file.id)).toBeNull()
      expect(await repository.swapImage('bundles', 999999, file.id)).toBeNull()
      expect(await repository.findImage('items', itemId)).toEqual({
        imageId: null,
        imagePath: null,
      })
    })

    // The swaps and restocks need connections of their own to run at once; the client of the specs has a single one
    describe('at the same time', () => {
      let pool: Pool
      let poolRepository: OrderCatalogTestRepository

      beforeAll(async () => {
        pool = mysql.createPool({
          host: process.env.TEST_DB_HOST!,
          port: Number(process.env.TEST_DB_PORT),
          user: process.env.TEST_DB_USER!,
          password: process.env.TEST_DB_PASSWORD!,
          database: process.env.TEST_DB_NAME!,
          connectionLimit: 2,
        })
        // opens both connections up front, so the swaps start together
        const connections = await Promise.all(
          Array.from({ length: 2 }, () => pool.getConnection()),
        )
        for (const connection of connections) {
          connection.release()
        }
        poolRepository = new OrderCatalogTestRepository(
          drizzle({ client: pool }),
        )
      })

      afterAll(async () => {
        await pool.end()
      })

      // Reading the stock first and writing the sum back would let the second restock overwrite the first
      it('should add two restocks at once without losing one', async () => {
        const id = await seedItem({ stock: 2, minStock: 20 })

        const results = await Promise.all([
          poolRepository.restock(id, 5),
          poolRepository.restock(id, 5),
        ])

        expect(results.toSorted((a, b) => (a ?? 0) - (b ?? 0))).toEqual([7, 12])
        expect(await repository.findItemStock(id)).toBe(12)
      })

      // Without the lock both would read the empty image before either set its own, and the first one's would be
      // orphaned
      it('should hand each of two swaps a different image to delete', async () => {
        const [first, second] = [await seedFile(), await seedFile()]
        const id = await seedItem()

        const replaced = await Promise.all([
          poolRepository.swapImage('items', id, first.id),
          poolRepository.swapImage('items', id, second.id),
        ])

        const current = await repository.findImage('items', id)
        const overwritten = current?.imageId === first.id ? second : first
        expect(replaced).toEqual(
          expect.arrayContaining([
            { imageId: null, imagePath: null },
            { imageId: overwritten.id, imagePath: overwritten.filePath },
          ]),
        )
      })
    })
  })
})

describe('item tags of a fresh database', () => {
  let isolated: IsolatedDatabase

  beforeAll(async () => {
    isolated = await createIsolatedDatabase()
  }, ISOLATED_DATABASE_TIMEOUT)

  afterAll(async () => {
    await isolated.stop()
  })

  // The migrations run before the seed and insert no tag into a database without settings, so the seed alone holds
  // every tag, and a tag inserted by both would fail on the unique key
  it('holds every tag of ITEM_TAGS', async () => {
    const before = await isolated.db.select().from(itemTagsTable)
    expect(before).toEqual([])

    await isolated.db.transaction(async (tx) => {
      await seedItemTags(tx)
    })

    const tags = await isolated.db
      .select()
      .from(itemTagsTable)
      .orderBy(asc(itemTagsTable.id))
    expect(tags).toEqual(ITEM_TAGS.map((tag) => ({ ...tag })))
  })
})

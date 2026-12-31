import type { MySql2Database } from 'drizzle-orm/mysql2'
import { and, asc, eq, inArray, isNotNull, lt, sql } from 'drizzle-orm'
import itemsTable from '../schema/orders/items'
import itemGroupsTable from '../schema/orders/itemGroups'
import itemGroupAssociationsTable from '../schema/orders/itemGroupAssociations'
import itemTagAssociationsTable from '../schema/orders/itemTagAssociations'
import paymentMethodsTable from '../schema/orders/paymentMethods'
import ordersTable from '../schema/orders/orders'
import filesTable from '../schema/independent/files'
import discountTargetsTable from '../schema/orders/discountTargets'
import OrderError from '../../services/orders/OrderError'
import {
  bundleAvailability,
  bundleTags,
} from '../../services/orders/orderLines'
import { ErrorCodes } from '../../fastify/errors/customErrors'
import DiscountsRepository, { type CurrentDiscount } from './Discounts'
import effectivePrice, {
  isTargeted,
  type PricedEntry,
} from '@repo/shared/src/api/general/orders/effectivePrice'
import type {
  OrderCatalogPayload,
  OrderLineContent,
} from '@repo/shared/src/api/general/orders/orderCatalog.schema'
import type {
  AdminOrderCatalogPayload,
  CatalogImageKind,
  OrderBundleBody,
  OrderItemBody,
  PaymentMethodBody,
} from '@repo/shared/src/api/admin/orders/orderCatalogAdmin.schema'
import {
  ORDER_LINE_MAX_QUANTITY,
  ORDER_STOCK_MAX,
} from '@repo/shared/src/api/general/orders/orderTypes'
import { DiscountTargetKind } from '@repo/shared/src/api/admin/orders/discounts.schema'

type Transaction = Parameters<Parameters<MySql2Database['transaction']>[0]>[0]

export interface CatalogImage {
  imageId: number | null
  imagePath: string | null
}

// A bundle's item with its current stock, which limits how many of the bundle are available
type BundleContent = OrderLineContent & { stock: number | null }

const catalogTables = { items: itemsTable, bundles: itemGroupsTable }

// Whether the discount names an entry of the offer, by the same match the prices use
const targetsAnyOf = (
  discount: CurrentDiscount,
  entries: readonly PricedEntry[],
): boolean =>
  discount.targets.some((target) =>
    entries.some((entry) => isTargeted(target, entry)),
  )

const itemColumns = {
  id: itemsTable.id,
  name: itemsTable.name,
  description: itemsTable.description,
  price: itemsTable.price,
  stock: itemsTable.stock,
  imagePath: filesTable.filePath,
}
const adminItemColumns = {
  ...itemColumns,
  minStock: itemsTable.minStock,
  restockAlertedAt: itemsTable.restockAlertedAt,
  isActive: itemsTable.isActive,
}
const bundleColumns = {
  id: itemGroupsTable.id,
  name: itemGroupsTable.name,
  description: itemGroupsTable.description,
  price: itemGroupsTable.price,
  imagePath: filesTable.filePath,
}
const paymentMethodColumns = {
  id: paymentMethodsTable.id,
  name: paymentMethodsTable.name,
  kind: paymentMethodsTable.kind,
}

// The columns an admin sets. A body may carry more keys than its schema names, and drizzle writes every column among
// them: an imageId would point the item at any file around the upload, an id would change the primary key.
const itemFields = ({
  name,
  description,
  price,
  stock,
  minStock,
  isActive,
}: OrderItemBody) => ({
  name,
  description,
  price,
  stock,
  minStock,
  isActive,
})
const bundleFields = ({
  name,
  description,
  price,
  isActive,
}: OrderBundleBody) => ({ name, description, price, isActive })
const paymentMethodFields = ({ name, isActive, kind }: PaymentMethodBody) => ({
  name,
  isActive,
  kind,
})

const toLineContent = ({
  itemId,
  name,
  quantity,
}: BundleContent): OrderLineContent => ({ itemId, name, quantity })

class OrderCatalogRepository {
  constructor(protected db: MySql2Database) {}

  // What attendees can order: the active items, the active bundles, whatever their items are switched to, with how
  // many of them the current stock of their items allows, and the active payment methods; each sorted by name
  // Prices the offer at `now`, the daily windows of the discounts read in `timeZone`, the party's zone. The discounts
  // that run later come along, so the shop can work the prices out again when one starts or ends.
  async findOffer(
    now: Date,
    timeZone: string,
  ): Promise<Omit<OrderCatalogPayload, 'serverNow'>> {
    const items = await this.db
      .select(itemColumns)
      .from(itemsTable)
      .leftJoin(filesTable, eq(filesTable.id, itemsTable.imageId))
      .where(eq(itemsTable.isActive, true))
      .orderBy(asc(itemsTable.name), asc(itemsTable.id))
      .execute()
    const bundles = await this.db
      .select(bundleColumns)
      .from(itemGroupsTable)
      .leftJoin(filesTable, eq(filesTable.id, itemGroupsTable.imageId))
      .where(eq(itemGroupsTable.isActive, true))
      .orderBy(asc(itemGroupsTable.name), asc(itemGroupsTable.id))
      .execute()
    const contents = await this.findContents(bundles.map((bundle) => bundle.id))
    // A bundle may hold an item that is switched off, so the tags are read for its items as well
    const tagIdsByItem = await this.findTagIds([
      ...new Set([
        ...items.map((item) => item.id),
        ...[...contents.values()].flatMap((bundleContents) =>
          bundleContents.map((content) => content.itemId),
        ),
      ]),
    ])
    const paymentMethods = await this.db
      .select(paymentMethodColumns)
      .from(paymentMethodsTable)
      .where(eq(paymentMethodsTable.isActive, true))
      .orderBy(asc(paymentMethodsTable.name), asc(paymentMethodsTable.id))
      .execute()
    const current = await new DiscountsRepository(this.db).findCurrent(now)

    const entries: PricedEntry[] = []
    const priced = (entry: PricedEntry) => {
      entries.push(entry)
      return {
        ...effectivePrice(entry, now, current, timeZone),
        listPrice: entry.listPrice,
      }
    }

    const offeredItems = items.map((item) => {
      const tagIds = tagIdsByItem.get(item.id) ?? []
      return {
        ...item,
        ...priced({ kind: 'item', id: item.id, listPrice: item.price, tagIds }),
        tagIds,
      }
    })
    const offeredBundles = bundles.map((bundle) => {
      const bundleContents = contents.get(bundle.id) ?? []
      const tagIds = bundleTags(
        bundleContents.map((content) => tagIdsByItem.get(content.itemId) ?? []),
      )
      return {
        ...bundle,
        ...priced({
          kind: 'itemGroup',
          id: bundle.id,
          listPrice: bundle.price,
        }),
        available: bundleAvailability(bundleContents),
        contents: bundleContents.map(toLineContent),
        tagIds,
      }
    })

    return {
      items: offeredItems,
      bundles: offeredBundles,
      paymentMethods,
      discounts: current
        .filter((discount) => targetsAnyOf(discount, entries))
        .map(({ startsAt, endsAt, ...discount }) => ({
          ...discount,
          targets: [...discount.targets],
          startsAt: startsAt.toISOString(),
          endsAt: endsAt.toISOString(),
        })),
    }
  }

  // The admin's catalog: everything, what is switched off included, sorted as the offer
  async findAll(): Promise<AdminOrderCatalogPayload> {
    const items = await this.db
      .select(adminItemColumns)
      .from(itemsTable)
      .leftJoin(filesTable, eq(filesTable.id, itemsTable.imageId))
      .orderBy(asc(itemsTable.name), asc(itemsTable.id))
      .execute()
    const tagIdsByItem = await this.findTagIds(items.map((item) => item.id))
    const bundles = await this.db
      .select({ ...bundleColumns, isActive: itemGroupsTable.isActive })
      .from(itemGroupsTable)
      .leftJoin(filesTable, eq(filesTable.id, itemGroupsTable.imageId))
      .orderBy(asc(itemGroupsTable.name), asc(itemGroupsTable.id))
      .execute()
    const contents = await this.findContents(bundles.map((bundle) => bundle.id))
    const paymentMethods = await this.db
      .select({
        ...paymentMethodColumns,
        isActive: paymentMethodsTable.isActive,
      })
      .from(paymentMethodsTable)
      .orderBy(asc(paymentMethodsTable.name), asc(paymentMethodsTable.id))
      .execute()

    return {
      items: items.map((item) => ({
        ...item,
        restockAlertedAt: item.restockAlertedAt?.toISOString() ?? null,
        tagIds: tagIdsByItem.get(item.id) ?? [],
      })),
      bundles: bundles.map((bundle) => ({
        ...bundle,
        contents: (contents.get(bundle.id) ?? []).map(toLineContent),
      })),
      paymentMethods,
    }
  }

  async createItem(item: OrderItemBody): Promise<{ id: number }> {
    return await this.db.transaction(
      async (transaction) => {
        const [{ id }] = await transaction
          .insert(itemsTable)
          .values(itemFields(item))
          .$returningId()
        await this.replaceTags(transaction, id, item.tagIds)
        return { id }
      },
      { isolationLevel: 'read committed' },
    )
  }

  // Orders and restocks change the stock while the admin's form is open, so the form's loadedStock decides: a stock
  // left as loaded keeps the current one, a changed one is written only while the current one is still the loaded
  // one, and refused otherwise (orderItemStockChanged). The restock flag stays only while the item is still short of
  // the same minimum: a stock at the minimum or above, a stock that is unlimited by now and a changed or removed
  // minimum all start the next shortage afresh. Reads the row under its lock first, since a single UPDATE would see
  // its own new values and not the old minimum.
  async updateItem(
    id: number,
    item: OrderItemBody,
    loadedStock: number | null,
  ): Promise<boolean> {
    return await this.db.transaction(
      async (transaction) => {
        const rows = await transaction
          .select({
            stock: itemsTable.stock,
            minStock: itemsTable.minStock,
            restockAlertedAt: itemsTable.restockAlertedAt,
          })
          .from(itemsTable)
          .where(eq(itemsTable.id, id))
          .for('update')
          .execute()
        if (!rows.length) {
          return false
        }

        const [{ stock: currentStock, minStock, restockAlertedAt }] = rows
        const isStockKept = item.stock === loadedStock
        if (!isStockKept && currentStock !== loadedStock) {
          throw new OrderError(ErrorCodes.orderItemStockChanged)
        }
        const stock = isStockKept ? currentStock : item.stock
        const isStillShort =
          stock !== null &&
          item.minStock !== null &&
          stock < item.minStock &&
          item.minStock === minStock
        await transaction
          .update(itemsTable)
          .set({
            ...itemFields(item),
            stock,
            restockAlertedAt: isStillShort ? restockAlertedAt : null,
          })
          .where(eq(itemsTable.id, id))
          .execute()
        await this.replaceTags(transaction, id, item.tagIds)
        return true
      },
      { isolationLevel: 'read committed' },
    )
  }

  // The items below their minimum stock, sorted by name; an unlimited item and one without a minimum are never short
  async findShortItems(): Promise<
    {
      id: number
      name: string
      stock: number
      minStock: number
      restockAlertedAt: Date | null
    }[]
  > {
    const rows = await this.db
      .select({
        id: itemsTable.id,
        name: itemsTable.name,
        stock: itemsTable.stock,
        minStock: itemsTable.minStock,
        restockAlertedAt: itemsTable.restockAlertedAt,
      })
      .from(itemsTable)
      .where(
        and(
          isNotNull(itemsTable.stock),
          isNotNull(itemsTable.minStock),
          lt(itemsTable.stock, itemsTable.minStock),
        ),
      )
      .orderBy(asc(itemsTable.name), asc(itemsTable.id))
      .execute()
    // The where clause keeps both columns from being null, which the row types don't know
    return rows.flatMap(({ stock, minStock, ...row }) =>
      stock === null || minStock === null ? [] : [{ ...row, stock, minStock }],
    )
  }

  // Adds bought items to the stock and resolves the new stock, null for an item that doesn't exist or is unlimited.
  // One UPDATE adds and clears the flag, so two restocks at once can't lose one of them; the flag's condition tests
  // the new stock: Drizzle emits the SET clause in the order the columns are declared in the table, `stock` before
  // `restockAlertedAt`, and MariaDB applies the assignments left to right. A stock past ORDER_STOCK_MAX is refused with
  // orderStockTooHigh, since the item's form could no longer save it.
  async restock(id: number, quantity: number): Promise<number | null> {
    return await this.db.transaction(
      async (transaction) => {
        const result = await transaction
          .update(itemsTable)
          .set({
            stock: sql`${itemsTable.stock} + ${quantity}`,
            restockAlertedAt: sql`if(${itemsTable.minStock} is not null and ${itemsTable.stock} >= ${itemsTable.minStock}, null, ${itemsTable.restockAlertedAt})`,
          })
          .where(
            and(
              eq(itemsTable.id, id),
              isNotNull(itemsTable.stock),
              sql`${itemsTable.stock} + ${quantity} <= ${ORDER_STOCK_MAX}`,
            ),
          )
          .execute()
        if (!result[0].affectedRows) {
          const items = await transaction
            .select({ stock: itemsTable.stock })
            .from(itemsTable)
            .where(eq(itemsTable.id, id))
            .execute()
          const item = items.at(0)
          if (item && item.stock !== null) {
            throw new OrderError(ErrorCodes.orderStockTooHigh)
          }
          return null
        }

        const [{ stock }] = await transaction
          .select({ stock: itemsTable.stock })
          .from(itemsTable)
          .where(eq(itemsTable.id, id))
          .execute()
        return stock
      },
      { isolationLevel: 'read committed' },
    )
  }

  // A target has no foreign key, so the delete of an item or bundle takes its targets along. Otherwise one would stay
  // among a discount's targets, and as a restore can lower the next id, it could later match a new item.
  private async removeDiscountTargets(
    transaction: Transaction,
    kind: DiscountTargetKind,
    targetId: number,
  ) {
    await transaction
      .delete(discountTargetsTable)
      .where(
        and(
          eq(discountTargetsTable.kind, kind),
          eq(discountTargetsTable.targetId, targetId),
        ),
      )
      .execute()
  }

  // Refuses an item a bundle holds, it is taken out of the bundle first; the orders keep its name and price. Locks the
  // item's row, so a bundle can't take it in between the check and the delete. Resolves the item's image for the
  // caller to delete the file, null when there is no such item.
  async removeItem(id: number): Promise<CatalogImage | null> {
    return await this.db.transaction(
      async (transaction) => {
        const isLocked = await this.lockRow(transaction, 'items', id)
        if (!isLocked) {
          return null
        }
        const contents = await transaction
          .select({ itemGroupId: itemGroupAssociationsTable.itemGroupId })
          .from(itemGroupAssociationsTable)
          .where(eq(itemGroupAssociationsTable.itemId, id))
          .limit(1)
          .execute()
        if (contents.length) {
          throw new OrderError(ErrorCodes.orderItemInBundle)
        }

        const image = await this.findImageOf(transaction, 'items', id)
        await transaction
          .delete(itemsTable)
          .where(eq(itemsTable.id, id))
          .execute()
        await this.removeDiscountTargets(
          transaction,
          DiscountTargetKind.ITEM,
          id,
        )
        return image
      },
      { isolationLevel: 'read committed' },
    )
  }

  async createBundle(bundle: OrderBundleBody): Promise<{ id: number }> {
    return await this.db.transaction(
      async (transaction) => {
        const merged = await this.lockContents(transaction, bundle.contents)
        const [{ id }] = await transaction
          .insert(itemGroupsTable)
          .values(bundleFields(bundle))
          .$returningId()
        await transaction
          .insert(itemGroupAssociationsTable)
          .values(merged.map((content) => ({ ...content, itemGroupId: id })))
          .execute()
        return { id }
      },
      { isolationLevel: 'read committed' },
    )
  }

  // Replaces the bundle's contents with the given ones; false when there is no such bundle
  async updateBundle(id: number, bundle: OrderBundleBody): Promise<boolean> {
    return await this.db.transaction(
      async (transaction) => {
        const isLocked = await this.lockRow(transaction, 'bundles', id)
        if (!isLocked) {
          return false
        }
        const merged = await this.lockContents(transaction, bundle.contents)

        await transaction
          .update(itemGroupsTable)
          .set(bundleFields(bundle))
          .where(eq(itemGroupsTable.id, id))
          .execute()
        await transaction
          .delete(itemGroupAssociationsTable)
          .where(eq(itemGroupAssociationsTable.itemGroupId, id))
          .execute()
        await transaction
          .insert(itemGroupAssociationsTable)
          .values(merged.map((content) => ({ ...content, itemGroupId: id })))
          .execute()
        return true
      },
      { isolationLevel: 'read committed' },
    )
  }

  // Its contents go with it (onDelete cascade), the orders keep its name, price and contents. Resolves the bundle's
  // image for the caller to delete the file, null when there is no such bundle.
  async removeBundle(id: number): Promise<CatalogImage | null> {
    return await this.db.transaction(
      async (transaction) => {
        const isLocked = await this.lockRow(transaction, 'bundles', id)
        if (!isLocked) {
          return null
        }

        const image = await this.findImageOf(transaction, 'bundles', id)
        await transaction
          .delete(itemGroupsTable)
          .where(eq(itemGroupsTable.id, id))
          .execute()
        await this.removeDiscountTargets(
          transaction,
          DiscountTargetKind.ITEM_GROUP,
          id,
        )
        return image
      },
      { isolationLevel: 'read committed' },
    )
  }

  async createPaymentMethod(
    method: PaymentMethodBody,
  ): Promise<{ id: number }> {
    const [{ id }] = await this.db
      .insert(paymentMethodsTable)
      .values(paymentMethodFields(method))
      .$returningId()
    return { id }
  }

  async updatePaymentMethod(
    id: number,
    method: PaymentMethodBody,
  ): Promise<boolean> {
    const result = await this.db
      .update(paymentMethodsTable)
      .set(paymentMethodFields(method))
      .where(eq(paymentMethodsTable.id, id))
      .execute()
    return result[0].affectedRows > 0
  }

  // Refuses a payment method that orders use, it is switched inactive instead; false when there is no such method
  async removePaymentMethod(id: number): Promise<boolean> {
    return await this.db.transaction(
      async (transaction) => {
        const methods = await transaction
          .select({ id: paymentMethodsTable.id })
          .from(paymentMethodsTable)
          .where(eq(paymentMethodsTable.id, id))
          .for('update')
          .execute()
        if (!methods.length) {
          return false
        }
        const orders = await transaction
          .select({ id: ordersTable.id })
          .from(ordersTable)
          .where(eq(ordersTable.paymentMethodId, id))
          .limit(1)
          .execute()
        if (orders.length) {
          throw new OrderError(ErrorCodes.orderPaymentMethodInUse)
        }

        await transaction
          .delete(paymentMethodsTable)
          .where(eq(paymentMethodsTable.id, id))
          .execute()
        return true
      },
      { isolationLevel: 'read committed' },
    )
  }

  // null when there is no such item or bundle
  async findImage(
    kind: CatalogImageKind,
    id: number,
  ): Promise<CatalogImage | null> {
    return await this.findImageOf(this.db, kind, id)
  }

  // Swaps the image under a lock of the row and resolves the image it held before, for the caller to delete; two swaps
  // at once would otherwise both read the same old image and orphan the one the first of them set. null when there is
  // no such item or bundle, which can be deleted between findImage and here.
  async swapImage(
    kind: CatalogImageKind,
    id: number,
    imageId: number | null,
  ): Promise<CatalogImage | null> {
    return await this.db.transaction(
      async (transaction) => {
        const isLocked = await this.lockRow(transaction, kind, id)
        if (!isLocked) {
          return null
        }
        const previous = await this.findImageOf(transaction, kind, id)
        const table = catalogTables[kind]
        await transaction
          .update(table)
          .set({ imageId })
          .where(eq(table.id, id))
          .execute()
        return previous
      },
      { isolationLevel: 'read committed' },
    )
  }

  private async findImageOf(
    db: MySql2Database | Transaction,
    kind: CatalogImageKind,
    id: number,
  ): Promise<CatalogImage | null> {
    const table = catalogTables[kind]
    const result = await db
      .select({ imageId: table.imageId, imagePath: filesTable.filePath })
      .from(table)
      .leftJoin(filesTable, eq(filesTable.id, table.imageId))
      .where(eq(table.id, id))
      .execute()
    return result[0] ?? null
  }

  // The bundles' contents with the current stock of their items, each bundle's sorted by item name
  private async findContents(
    bundleIds: number[],
  ): Promise<Map<number, BundleContent[]>> {
    const contentsByBundle = new Map<number, BundleContent[]>()
    if (!bundleIds.length) {
      return contentsByBundle
    }

    const contents = await this.db
      .select({
        bundleId: itemGroupAssociationsTable.itemGroupId,
        itemId: itemGroupAssociationsTable.itemId,
        name: itemsTable.name,
        quantity: itemGroupAssociationsTable.quantity,
        stock: itemsTable.stock,
      })
      .from(itemGroupAssociationsTable)
      .innerJoin(
        itemsTable,
        eq(itemsTable.id, itemGroupAssociationsTable.itemId),
      )
      .where(inArray(itemGroupAssociationsTable.itemGroupId, bundleIds))
      .orderBy(asc(itemsTable.name), asc(itemsTable.id))
      .execute()
    for (const { bundleId, ...content } of contents) {
      const bundleContents = contentsByBundle.get(bundleId) ?? []
      bundleContents.push(content)
      contentsByBundle.set(bundleId, bundleContents)
    }
    return contentsByBundle
  }

  // The tag ids of the items, ascending; an item without tags is missing from the map
  private async findTagIds(
    itemIds: readonly number[],
  ): Promise<Map<number, number[]>> {
    const tagIdsByItem = new Map<number, number[]>()
    if (!itemIds.length) {
      return tagIdsByItem
    }

    const rows = await this.db
      .select({
        itemId: itemTagAssociationsTable.itemId,
        itemTagId: itemTagAssociationsTable.itemTagId,
      })
      .from(itemTagAssociationsTable)
      .where(inArray(itemTagAssociationsTable.itemId, [...itemIds]))
      .orderBy(asc(itemTagAssociationsTable.itemTagId))
      .execute()
    for (const { itemId, itemTagId } of rows) {
      const tagIds = tagIdsByItem.get(itemId) ?? []
      tagIds.push(itemTagId)
      tagIdsByItem.set(itemId, tagIds)
    }
    return tagIdsByItem
  }

  // Replaces the item's tags with the given ones. The associations need no lock of their own: the item's write holds
  // the item's row, so the lock order stays as it was.
  private async replaceTags(
    transaction: Transaction,
    itemId: number,
    tagIds: readonly number[],
  ): Promise<void> {
    await transaction
      .delete(itemTagAssociationsTable)
      .where(eq(itemTagAssociationsTable.itemId, itemId))
      .execute()
    if (tagIds.length) {
      await transaction
        .insert(itemTagAssociationsTable)
        .values(tagIds.map((itemTagId) => ({ itemId, itemTagId })))
        .execute()
    }
  }

  // Locks the row of the item or bundle; false when there is none
  private async lockRow(
    transaction: Transaction,
    kind: CatalogImageKind,
    id: number,
  ): Promise<boolean> {
    const table = catalogTables[kind]
    const rows = await transaction
      .select({ id: table.id })
      .from(table)
      .where(eq(table.id, id))
      .for('update')
      .execute()
    return rows.length > 0
  }

  // Merges the contents of the same item by adding up their quantities, and locks the items' rows in ascending id, the
  // order every transaction locks items in, so an item can't be deleted before the bundle holds it. Refuses an item
  // that doesn't exist, and a merged quantity over the limit of one content, since the bundle is read back with one
  // content per item and saving it again would then fail the schema.
  private async lockContents(
    transaction: Transaction,
    contents: OrderBundleBody['contents'],
  ): Promise<{ itemId: number; quantity: number }[]> {
    const quantities = new Map<number, number>()
    for (const { itemId, quantity } of contents) {
      quantities.set(itemId, (quantities.get(itemId) ?? 0) + quantity)
    }
    const isTooLarge = [...quantities.values()].some(
      (quantity) => quantity > ORDER_LINE_MAX_QUANTITY,
    )
    if (isTooLarge) {
      throw new OrderError(ErrorCodes.orderBundleContentTooLarge)
    }
    const merged = [...quantities].sort(([a], [b]) => a - b)
    const itemIds = merged.map(([itemId]) => itemId)

    const items = await transaction
      .select({ id: itemsTable.id })
      .from(itemsTable)
      .where(inArray(itemsTable.id, itemIds))
      .orderBy(asc(itemsTable.id))
      .for('update')
      .execute()
    if (items.length !== itemIds.length) {
      throw new OrderError(ErrorCodes.notFound)
    }

    return merged.map(([itemId, quantity]) => ({ itemId, quantity }))
  }
}

export default OrderCatalogRepository

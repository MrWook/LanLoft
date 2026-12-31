import { eq, inArray } from 'drizzle-orm'
import { randomUUID } from 'node:crypto'
import OrderCatalogRepository from '../../../src/db/repository/OrderCatalog'
import itemsTable, { ItemsTableNew } from '../../../src/db/schema/orders/items'
import itemGroupsTable, {
  ItemGroupsTableNew,
} from '../../../src/db/schema/orders/itemGroups'
import itemGroupAssociationsTable from '../../../src/db/schema/orders/itemGroupAssociations'
import itemTagsTable from '../../../src/db/schema/orders/itemTags'
import { ITEM_TAGS } from '@repo/shared/src/api/general/orders/itemTags'
import paymentMethodsTable, {
  PaymentMethodsTableNew,
} from '../../../src/db/schema/orders/paymentMethods'

class OrderCatalogTestRepository extends OrderCatalogRepository {
  async seedItem(overrides?: Partial<ItemsTableNew>): Promise<number> {
    const [{ id }] = await this.db
      .insert(itemsTable)
      .values({
        name: `Item ${randomUUID()}`,
        description: '',
        price: 250,
        stock: null,
        isActive: true,
        ...overrides,
      })
      .$returningId()
    return id
  }

  async seedBundle(
    contents: { itemId: number; quantity: number }[],
    overrides?: Partial<ItemGroupsTableNew>,
  ): Promise<number> {
    const [{ id }] = await this.db
      .insert(itemGroupsTable)
      .values({
        name: `Bundle ${randomUUID()}`,
        description: '',
        price: 400,
        isActive: true,
        ...overrides,
      })
      .$returningId()
    if (contents.length) {
      await this.db
        .insert(itemGroupAssociationsTable)
        .values(contents.map((content) => ({ ...content, itemGroupId: id })))
        .execute()
    }
    return id
  }

  // The repository specs run on a migrated database that is never seeded, so the tags are missing there. The specs
  // share it and run in parallel, so a tag that is already there is left alone.
  async seedItemTags(): Promise<void> {
    await this.db
      .insert(itemTagsTable)
      .ignore()
      .values([...ITEM_TAGS])
  }

  async seedPaymentMethod(
    overrides?: Partial<PaymentMethodsTableNew>,
  ): Promise<number> {
    const [{ id }] = await this.db
      .insert(paymentMethodsTable)
      .values({
        name: `Payment method ${randomUUID()}`,
        isActive: true,
        ...overrides,
      })
      .$returningId()
    return id
  }

  async findRestockAlertedAt(id: number): Promise<Date | null> {
    const result = await this.db
      .select({ restockAlertedAt: itemsTable.restockAlertedAt })
      .from(itemsTable)
      .where(eq(itemsTable.id, id))
      .execute()
    return result[0]?.restockAlertedAt ?? null
  }

  async findItemStock(id: number): Promise<number | null> {
    const result = await this.db
      .select({ stock: itemsTable.stock })
      .from(itemsTable)
      .where(eq(itemsTable.id, id))
      .execute()
    return result[0]?.stock ?? null
  }

  // Before deleteItems: an item in a bundle can't be deleted, the bundle's contents go with the bundle
  async deleteBundles(ids: number[]): Promise<void> {
    if (ids.length) {
      await this.db
        .delete(itemGroupsTable)
        .where(inArray(itemGroupsTable.id, ids))
        .execute()
    }
  }

  async deleteItems(ids: number[]): Promise<void> {
    if (ids.length) {
      await this.db
        .delete(itemsTable)
        .where(inArray(itemsTable.id, ids))
        .execute()
    }
  }

  // After the orders that use them
  async deletePaymentMethods(ids: number[]): Promise<void> {
    if (ids.length) {
      await this.db
        .delete(paymentMethodsTable)
        .where(inArray(paymentMethodsTable.id, ids))
        .execute()
    }
  }
}

export default OrderCatalogTestRepository

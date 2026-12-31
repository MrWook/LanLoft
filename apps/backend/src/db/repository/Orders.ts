import type { MySql2Database } from 'drizzle-orm/mysql2'
import {
  type SQL,
  and,
  asc,
  countDistinct,
  desc,
  eq,
  gte,
  inArray,
  isNotNull,
  sql,
} from 'drizzle-orm'
import ordersTable from '../schema/orders/orders'
import orderItemsTable from '../schema/orders/orderItems'
import itemsTable from '../schema/orders/items'
import itemGroupsTable from '../schema/orders/itemGroups'
import itemGroupAssociationsTable from '../schema/orders/itemGroupAssociations'
import paymentMethodsTable from '../schema/orders/paymentMethods'
import usersTable from '../schema/users'
import OrderError from '../../services/orders/OrderError'
import {
  type CatalogBundleRow,
  type StoredLine,
  itemTotals,
  priceOrder,
  stockToReturn,
} from '../../services/orders/orderLines'
import { ErrorCodes } from '../../fastify/errors/customErrors'
import {
  CLOSED_ORDER_STATUSES,
  OPEN_ORDER_STATUSES,
  OrderLineKind,
  OrderScope,
  OrderStatus,
  isOrderCancelable,
  isOrderFinal,
  isOrderStatusChangeAllowed,
  orderTotal,
} from '@repo/shared/src/api/general/orders/orderTypes'
import type {
  OrderEntry,
  OrderLine,
} from '@repo/shared/src/api/general/orders/orderList.schema'
import type { RequestedOrderLine } from '@repo/shared/src/api/general/orders/placeOrder.schema'
import type { OrderReportPayload } from '@repo/shared/src/api/admin/orders/orderReport.schema'

type Transaction = Parameters<Parameters<MySql2Database['transaction']>[0]>[0]

// The orders the report counts: the ones still to prepare and the ones handed out
const REPORTED_STATUSES = [...OPEN_ORDER_STATUSES, OrderStatus.DONE]

const uniqueAscending = (ids: number[]) =>
  [...new Set(ids)].sort((a, b) => a - b)

class OrdersRepository {
  constructor(protected db: MySql2Database) {}

  // Places the order with the prices, names and bundle contents of the catalog at this moment, and takes the stock of
  // its items. Locks the bundles' rows and then the items' rows in ascending id, the order the catalog's bundle changes
  // lock them in, so orders at once can't take more than the stock, and a bundle can't change in between.
  async place(
    userId: number,
    order: {
      paymentMethodId: number
      note: string
      lines: RequestedOrderLine[]
    },
    now: Date,
  ): Promise<{ id: number }> {
    return await this.db.transaction(
      async (transaction) => {
        const paymentMethods = await transaction
          .select({ id: paymentMethodsTable.id })
          .from(paymentMethodsTable)
          .where(
            and(
              eq(paymentMethodsTable.id, order.paymentMethodId),
              eq(paymentMethodsTable.isActive, true),
            ),
          )
          .execute()
        if (!paymentMethods.length) {
          throw new OrderError(ErrorCodes.orderPaymentMethodUnavailable)
        }

        const bundles = await this.lockBundles(
          transaction,
          uniqueAscending(
            order.lines
              .filter((line) => line.kind === OrderLineKind.BUNDLE)
              .map((line) => line.id),
          ),
        )
        const itemIds = uniqueAscending([
          ...order.lines
            .filter((line) => line.kind === OrderLineKind.ITEM)
            .map((line) => line.id),
          ...bundles.flatMap((bundle) =>
            bundle.contents.map((content) => content.itemId),
          ),
        ])
        const items = itemIds.length
          ? await transaction
              .select({
                id: itemsTable.id,
                name: itemsTable.name,
                price: itemsTable.price,
                stock: itemsTable.stock,
                isActive: itemsTable.isActive,
              })
              .from(itemsTable)
              .where(inArray(itemsTable.id, itemIds))
              .orderBy(asc(itemsTable.id))
              .for('update')
              .execute()
          : []

        const { lines, demand } = priceOrder(order.lines, items, bundles)

        for (const { id, stock } of items) {
          const quantity = demand.get(id)
          if (stock === null || quantity === undefined) {
            continue
          }
          const result = await transaction
            .update(itemsTable)
            .set({ stock: sql`${itemsTable.stock} - ${quantity}` })
            .where(and(eq(itemsTable.id, id), gte(itemsTable.stock, quantity)))
            .execute()
          if (!result[0].affectedRows) {
            throw new OrderError(ErrorCodes.orderOutOfStock)
          }
        }

        const [{ id }] = await transaction
          .insert(ordersTable)
          .values({
            userId,
            paymentMethodId: order.paymentMethodId,
            status: OrderStatus.ORDERED,
            isLocked: false,
            isPaid: false,
            note: order.note,
            createdAt: now,
            statusChangedAt: now,
          })
          .$returningId()
        // an item line names only its item, a bundle line only its bundle: the database has no check for it
        await transaction
          .insert(orderItemsTable)
          .values(
            lines.map((line) => ({
              orderId: id,
              itemId: line.itemId,
              itemGroupId: line.itemGroupId,
              name: line.name,
              price: line.price,
              quantity: line.quantity,
              contents: line.contents,
            })),
          )
          .execute()
        return { id }
      },
      { isolationLevel: 'read committed' },
    )
  }

  // The user's orders, newest first
  async findByUser(userId: number): Promise<OrderEntry[]> {
    return await this.findEntries(eq(ordersTable.userId, userId), [
      desc(ordersTable.createdAt),
      desc(ordersTable.id),
    ])
  }

  // The attendee cancels their own order while it is ordered and not locked, and its stock goes back. Locks the order's
  // row, so a cancel and the counter's change of the same order happen one after the other. Another user's order is
  // not found, so nobody learns which orders exist.
  async cancel(id: number, userId: number, now: Date): Promise<void> {
    await this.db.transaction(
      async (transaction) => {
        const order = await this.lockOrder(transaction, id)
        if (order?.userId !== userId) {
          throw new OrderError(ErrorCodes.notFound)
        }
        if (!isOrderCancelable(order)) {
          throw new OrderError(ErrorCodes.orderNotCancelable)
        }

        await transaction
          .update(ordersTable)
          .set({ status: OrderStatus.CANCELED, statusChangedAt: now })
          .where(eq(ordersTable.id, id))
          .execute()
        await this.returnStock(
          transaction,
          await this.findStoredLines(transaction, id),
        )
      },
      { isolationLevel: 'read committed' },
    )
  }

  // The counter's queue: the open orders oldest first, as they are to be prepared; the closed ones newest status change
  // first
  async findByScope(scope: OrderScope): Promise<OrderEntry[]> {
    return scope === OrderScope.OPEN
      ? await this.findEntries(
          inArray(ordersTable.status, OPEN_ORDER_STATUSES),
          [asc(ordersTable.createdAt), asc(ordersTable.id)],
        )
      : await this.findEntries(
          inArray(ordersTable.status, CLOSED_ORDER_STATUSES),
          [desc(ordersTable.statusChangedAt), desc(ordersTable.id)],
        )
  }

  // The counter moves the order to a status isOrderStatusChangeAllowed permits; a rejected order gives its stock back.
  // Locks the order's row before the items, as the cancel does, so the attendee's cancel and the counter's change of
  // the same order happen one after the other.
  async updateStatus(
    id: number,
    status: OrderStatus,
    now: Date,
  ): Promise<void> {
    await this.db.transaction(
      async (transaction) => {
        const order = await this.lockOrder(transaction, id)
        if (!order) {
          throw new OrderError(ErrorCodes.notFound)
        }
        if (!isOrderStatusChangeAllowed(order.status, status)) {
          throw new OrderError(ErrorCodes.orderStatusInvalid)
        }

        await transaction
          .update(ordersTable)
          .set({ status, statusChangedAt: now })
          .where(eq(ordersTable.id, id))
          .execute()
        if (isOrderFinal(status)) {
          await this.returnStock(
            transaction,
            await this.findStoredLines(transaction, id),
          )
        }
      },
      { isolationLevel: 'read committed' },
    )
  }

  // Sets or clears the flag on an order of any status; false when there is no such order. The connection counts the
  // rows found rather than the rows changed, so setting the flag an order has already is true too.
  async setPaid(id: number, isPaid: boolean): Promise<boolean> {
    const result = await this.db
      .update(ordersTable)
      .set({ isPaid })
      .where(eq(ordersTable.id, id))
      .execute()
    return result[0].affectedRows > 0
  }

  // A locked order can't be canceled by the attendee; the counter still moves it through its statuses. The update
  // locks the order's row, so it lands before or after a cancel, never in between. False when there is no such order,
  // true also for an order that has the flag already.
  async setLocked(id: number, isLocked: boolean): Promise<boolean> {
    const result = await this.db
      .update(ordersTable)
      .set({ isLocked })
      .where(eq(ordersTable.id, id))
      .execute()
    return result[0].affectedRows > 0
  }

  // Locks every order that is ordered and not locked yet, so none of them can be canceled anymore; resolves how many.
  // Finds them without a lock and updates them by id, so the update locks only the order rows, as a status change
  // does; an update through the status index would lock its records before the rows, the reverse of a status change,
  // and could deadlock with one. The update checks again under the lock, so an order changed in between stays as it is.
  async lockOpen(): Promise<number> {
    const isLockable = and(
      eq(ordersTable.status, OrderStatus.ORDERED),
      eq(ordersTable.isLocked, false),
    )
    const orders = await this.db
      .select({ id: ordersTable.id })
      .from(ordersTable)
      .where(isLockable)
      .execute()
    if (!orders.length) {
      return 0
    }

    const result = await this.db
      .update(ordersTable)
      .set({ isLocked: true })
      .where(
        and(
          inArray(
            ordersTable.id,
            orders.map((order) => order.id),
          ),
          isLockable,
        ),
      )
      .execute()
    return result[0].affectedRows
  }

  // Deletes the order with its lines. An order that is still ordered or ready gives its stock back; a done one was
  // handed out, a rejected or canceled one gave its stock back when it got that status. Locks the order's row before
  // the items, as a status change does. False when there is no such order.
  async remove(id: number): Promise<boolean> {
    return await this.db.transaction(
      async (transaction) => {
        const order = await this.lockOrder(transaction, id)
        if (!order) {
          return false
        }

        if (OPEN_ORDER_STATUSES.includes(order.status)) {
          await this.returnStock(
            transaction,
            await this.findStoredLines(transaction, id),
          )
        }
        await transaction
          .delete(ordersTable)
          .where(eq(ordersTable.id, id))
          .execute()
        return true
      },
      { isolationLevel: 'read committed' },
    )
  }

  // What to buy in and prepare, and what came in: per item how many the ordered, ready and done orders hold, a bundle
  // counted as the items it held when it was ordered; per payment method the done orders, their total and how much of
  // it is unpaid, sorted by the method's name
  async report(): Promise<OrderReportPayload> {
    // the newest order first: an item's row takes the name of the first line itemTotals sees, so a renamed item's row
    // carries the name it was ordered under last
    const lines = await this.db
      .select({
        status: ordersTable.status,
        itemId: orderItemsTable.itemId,
        name: orderItemsTable.name,
        quantity: orderItemsTable.quantity,
        contents: orderItemsTable.contents,
      })
      .from(orderItemsTable)
      .innerJoin(ordersTable, eq(ordersTable.id, orderItemsTable.orderId))
      .where(inArray(ordersTable.status, REPORTED_STATUSES))
      .orderBy(
        desc(ordersTable.createdAt),
        desc(ordersTable.id),
        asc(orderItemsTable.id),
      )
      .execute()

    // A deleted item's own lines lost its id (the foreign key sets null), the contents of the bundle lines keep it. So
    // a bundle line counts as lines of its items, each with the id only while its item exists: the lines and the
    // contents of a deleted item then share one row, under its name.
    const contentItemIds = uniqueAscending(
      lines.flatMap(
        (line) => line.contents?.map((content) => content.itemId) ?? [],
      ),
    )
    const existingItemIds = new Set(
      contentItemIds.length
        ? (
            await this.db
              .select({ id: itemsTable.id })
              .from(itemsTable)
              .where(inArray(itemsTable.id, contentItemIds))
              .execute()
          ).map((item) => item.id)
        : [],
    )
    const itemLines = lines.flatMap((line) =>
      line.contents
        ? line.contents.map((content) => ({
            status: line.status,
            itemId: existingItemIds.has(content.itemId) ? content.itemId : null,
            name: content.name,
            quantity: content.quantity * line.quantity,
            contents: null,
          }))
        : [line],
    )

    const lineTotal = sql`${orderItemsTable.price} * ${orderItemsTable.quantity}`
    // the database sums into a decimal, which the driver hands over as a string
    const revenue = await this.db
      .select({
        paymentMethodId: paymentMethodsTable.id,
        name: paymentMethodsTable.name,
        orders: countDistinct(ordersTable.id),
        total: sql<number>`sum(${lineTotal})`.mapWith(Number),
        unpaidTotal:
          sql<number>`sum(case when ${ordersTable.isPaid} then 0 else ${lineTotal} end)`.mapWith(
            Number,
          ),
      })
      .from(ordersTable)
      .innerJoin(
        paymentMethodsTable,
        eq(paymentMethodsTable.id, ordersTable.paymentMethodId),
      )
      .innerJoin(orderItemsTable, eq(orderItemsTable.orderId, ordersTable.id))
      .where(eq(ordersTable.status, OrderStatus.DONE))
      .groupBy(paymentMethodsTable.id, paymentMethodsTable.name)
      .orderBy(asc(paymentMethodsTable.name), asc(paymentMethodsTable.id))
      .execute()

    return { itemTotals: itemTotals(itemLines), revenue }
  }

  // Locks the order's row, so the changes of one order happen one after the other; undefined when there is no such
  // order
  private async lockOrder(transaction: Transaction, id: number) {
    const orders = await transaction
      .select({
        userId: ordersTable.userId,
        status: ordersTable.status,
        isLocked: ordersTable.isLocked,
      })
      .from(ordersTable)
      .where(eq(ordersTable.id, id))
      .for('update')
      .execute()
    return orders.at(0)
  }

  // The order's lines as returnStock needs them
  private async findStoredLines(
    transaction: Transaction,
    orderId: number,
  ): Promise<StoredLine[]> {
    return await transaction
      .select({
        itemId: orderItemsTable.itemId,
        name: orderItemsTable.name,
        quantity: orderItemsTable.quantity,
        contents: orderItemsTable.contents,
      })
      .from(orderItemsTable)
      .where(eq(orderItemsTable.orderId, orderId))
      .execute()
  }

  // The orders with their payment method, their user (null once deleted) and their lines in the order they were placed
  private async findEntries(
    where: SQL | undefined,
    orderBy: SQL[],
  ): Promise<OrderEntry[]> {
    const orders = await this.db
      .select({
        id: ordersTable.id,
        userId: ordersTable.userId,
        username: usersTable.username,
        status: ordersTable.status,
        isLocked: ordersTable.isLocked,
        isPaid: ordersTable.isPaid,
        note: ordersTable.note,
        paymentMethodId: ordersTable.paymentMethodId,
        paymentMethodName: paymentMethodsTable.name,
        createdAt: ordersTable.createdAt,
        statusChangedAt: ordersTable.statusChangedAt,
      })
      .from(ordersTable)
      .innerJoin(
        paymentMethodsTable,
        eq(paymentMethodsTable.id, ordersTable.paymentMethodId),
      )
      .leftJoin(usersTable, eq(usersTable.id, ordersTable.userId))
      .where(where)
      .orderBy(...orderBy)
      .execute()
    if (!orders.length) {
      return []
    }

    const lines = await this.db
      .select({
        orderId: orderItemsTable.orderId,
        id: orderItemsTable.id,
        itemId: orderItemsTable.itemId,
        itemGroupId: orderItemsTable.itemGroupId,
        name: orderItemsTable.name,
        price: orderItemsTable.price,
        quantity: orderItemsTable.quantity,
        contents: orderItemsTable.contents,
      })
      .from(orderItemsTable)
      .where(
        inArray(
          orderItemsTable.orderId,
          orders.map((order) => order.id),
        ),
      )
      .orderBy(asc(orderItemsTable.id))
      .execute()
    const linesByOrder = new Map<number, OrderLine[]>()
    for (const { orderId, ...line } of lines) {
      const orderLines = linesByOrder.get(orderId) ?? []
      // a bundle line keeps its contents when the bundle is deleted, so they tell its kind
      orderLines.push({
        ...line,
        kind:
          line.contents === null ? OrderLineKind.ITEM : OrderLineKind.BUNDLE,
      })
      linesByOrder.set(orderId, orderLines)
    }

    return orders.map(({ createdAt, statusChangedAt, ...order }) => {
      const orderLines = linesByOrder.get(order.id) ?? []
      return {
        ...order,
        total: orderTotal(orderLines),
        createdAt: createdAt.toISOString(),
        statusChangedAt: statusChangedAt.toISOString(),
        lines: orderLines,
      }
    })
  }

  // Gives the stock of the lines back: a direct line to its item, a bundle line to the items the bundle held when it
  // was ordered. Locks the items in ascending id. An item deleted since gets nothing, an item that is unlimited by now
  // stays unlimited.
  private async returnStock(
    transaction: Transaction,
    lines: StoredLine[],
  ): Promise<void> {
    const returned = stockToReturn(lines)
    const itemIds = uniqueAscending([...returned.keys()])
    if (!itemIds.length) {
      return
    }

    const items = await transaction
      .select({ id: itemsTable.id })
      .from(itemsTable)
      .where(inArray(itemsTable.id, itemIds))
      .orderBy(asc(itemsTable.id))
      .for('update')
      .execute()
    for (const { id } of items) {
      await transaction
        .update(itemsTable)
        .set({ stock: sql`${itemsTable.stock} + ${returned.get(id)!}` })
        .where(and(eq(itemsTable.id, id), isNotNull(itemsTable.stock)))
        .execute()
    }
  }

  // Locks the rows of the bundles in ascending id and loads them with their contents, each bundle's sorted by item name
  // as the shop shows them. The lock comes before the items' locks, as in the catalog's bundle changes, which lock the
  // bundle and then its items: the order lines' foreign key would otherwise lock the bundle only after the items.
  private async lockBundles(
    transaction: Transaction,
    bundleIds: number[],
  ): Promise<CatalogBundleRow[]> {
    if (!bundleIds.length) {
      return []
    }

    const bundles = await transaction
      .select({
        id: itemGroupsTable.id,
        name: itemGroupsTable.name,
        price: itemGroupsTable.price,
        isActive: itemGroupsTable.isActive,
      })
      .from(itemGroupsTable)
      .where(inArray(itemGroupsTable.id, bundleIds))
      .orderBy(asc(itemGroupsTable.id))
      .for('update')
      .execute()
    if (!bundles.length) {
      return []
    }

    const contents = await transaction
      .select({
        bundleId: itemGroupAssociationsTable.itemGroupId,
        itemId: itemGroupAssociationsTable.itemId,
        quantity: itemGroupAssociationsTable.quantity,
      })
      .from(itemGroupAssociationsTable)
      .innerJoin(
        itemsTable,
        eq(itemsTable.id, itemGroupAssociationsTable.itemId),
      )
      .where(
        inArray(
          itemGroupAssociationsTable.itemGroupId,
          bundles.map((bundle) => bundle.id),
        ),
      )
      .orderBy(asc(itemsTable.name), asc(itemsTable.id))
      .execute()
    return bundles.map((bundle) => ({
      ...bundle,
      contents: contents
        .filter((content) => content.bundleId === bundle.id)
        .map(({ itemId, quantity }) => ({ itemId, quantity })),
    }))
  }
}

export default OrdersRepository

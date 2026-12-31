import type { MySql2Database } from 'drizzle-orm/mysql2'
import {
  type SQL,
  and,
  asc,
  count,
  countDistinct,
  desc,
  eq,
  gte,
  inArray,
  isNotNull,
  like,
  or,
  sql,
} from 'drizzle-orm'
import ordersTable from '../schema/orders/orders'
import orderItemsTable from '../schema/orders/orderItems'
import itemsTable from '../schema/orders/items'
import itemGroupsTable from '../schema/orders/itemGroups'
import itemGroupAssociationsTable from '../schema/orders/itemGroupAssociations'
import paymentMethodsTable from '../schema/orders/paymentMethods'
import itemTagAssociationsTable from '../schema/orders/itemTagAssociations'
import discountsTable from '../schema/orders/discounts'
import balanceTransactionsTable from '../schema/orders/balanceTransactions'
import usersTable from '../schema/users'
import BalanceRepository, { centsOf } from './Balance'
import DiscountsRepository from './Discounts'
import { DEFAULT_TIME_ZONE } from './Settings'
import isMissingReference from '../isMissingReference'
import toLikePattern from '../../services/search/likePattern'
import OrderError from '../../services/orders/OrderError'
import {
  type CatalogBundleRow,
  type LowStockItem,
  type StoredLine,
  bundleLinesAsItems,
  groupLinesByOrder,
  isNewShortage,
  itemTotals,
  type OrderPricing,
  priceOrder,
  searchedOrderId,
  stockToReturn,
} from '../../services/orders/orderLines'
import uniqueAscending from '../../helper/uniqueAscending'
import { ErrorCodes } from '../../fastify/errors/customErrors'
import {
  BalanceTransactionKind,
  CLOSED_ORDER_STATUSES,
  OPEN_ORDER_STATUSES,
  ORDER_STOCK_MAX,
  OrderLineKind,
  OrderScope,
  OrderStatus,
  PaymentMethodKind,
  isOrderCancelable,
  isOrderFinal,
  isOrderStatusChangeAllowed,
  orderTotal,
} from '@repo/shared/src/api/general/orders/orderTypes'
import type { OrderEntry } from '@repo/shared/src/api/general/orders/orderList.schema'
import type {
  ExpectedPrices,
  RequestedOrderLine,
} from '@repo/shared/src/api/general/orders/placeOrder.schema'
import type {
  DiscountGiven,
  OrderReportPayload,
} from '@repo/shared/src/api/admin/orders/orderReport.schema'
import {
  ADMIN_ORDERS_PAGE_SIZE,
  type AdminOrderEntry,
  type AdminOrderListPayload,
} from '@repo/shared/src/api/admin/orders/adminOrders.schema'

type Transaction = Parameters<Parameters<MySql2Database['transaction']>[0]>[0]

// What became of the order's charge on the balance when the order was canceled, rejected or deleted
export type OrderRefund =
  // the order had no charge on the balance, or it was refunded before
  | { status: 'none' }
  | {
      status: 'refunded'
      amount: number
      balance: { from: number; to: number }
    }
  // the order's user was deleted, so there is no balance to give the charge back to
  | { status: 'skipped'; amount: number }
  // a done order deleted without its items back on the shelf keeps its payment: the items were handed out
  | { status: 'kept'; amount: number }

// The money of an order that a cancel, a rejection or a delete touched, which the audit log records: the routes have
// no other way to learn the total and the refund of an order that may be gone by now
export interface OrderMoney {
  orderId: number
  userId: number | null
  total: number
  paymentMethod: { id: number; name: string }
  refund: OrderRefund
  // the cents the counter owes the user in cash: the total of an order paid at the counter by a manual method (paid
  // without a charge on the balance) that a rejection, a cancel or a delete undid, see moneyOf
  cashToHandBack: number
}

// The orders the report counts: the ones still to prepare and the ones handed out
const REPORTED_STATUSES = [...OPEN_ORDER_STATUSES, OrderStatus.DONE]

// The orders that "lock open orders" catches: ordered and not locked yet
const lockableOrder = () =>
  and(
    eq(ordersTable.status, OrderStatus.ORDERED),
    eq(ordersTable.isLocked, false),
  )

// The orders a search of the queue finds: a number (`#12` or `12`) is the order's id, which the counter calls out,
// and any text is looked for in the user's name, nickname and the note. No search finds every order.
const searchedOrder = (search: string | undefined) => {
  const text = search?.trim() ?? ''
  if (!text) {
    return undefined
  }
  const pattern = toLikePattern(text)
  const textMatch = or(
    like(usersTable.username, pattern),
    like(usersTable.nickname, pattern),
    like(ordersTable.note, pattern),
  )
  const id = searchedOrderId(text)
  return id === undefined ? textMatch : or(eq(ordersTable.id, id), textMatch)
}

// The orders' foreign key on their payment method
const PAYMENT_METHOD_FOREIGN_KEY =
  'orders_paymentMethodId_paymentMethods_id_fkey'

class OrdersRepository {
  constructor(protected db: MySql2Database) {}

  // Places the order with the prices, names and bundle contents of the catalog at this moment, and takes the stock of
  // its items. An order of a balance method is paid from the user's balance at once. Locks the user's row first, so two
  // orders at once can't spend the same money, and so the order's foreign key doesn't lock it only after the items, the
  // reverse of a refund; then the bundles and the items (insertPricedOrder).
  async place(
    userId: number,
    order: {
      paymentMethodId: number
      note: string
      lines: RequestedOrderLine[]
      // the prices the client showed; left out, they are not checked
      expectedPrices?: ExpectedPrices
    },
    now: Date,
    // the party's zone, which the daily windows of the discounts are read in
    timeZone: string = DEFAULT_TIME_ZONE,
  ): Promise<{ id: number; lowStock: LowStockItem[] }> {
    return await this.db.transaction(
      async (transaction) => {
        const kind = await this.findPaymentMethodKind(
          transaction,
          order.paymentMethodId,
        )
        await new BalanceRepository(this.db).lockUser(transaction, userId)

        const isCharged = kind === PaymentMethodKind.BALANCE
        const { id, total, lowStock } = await this.insertPricedOrder(
          transaction,
          {
            userId,
            paymentMethodId: order.paymentMethodId,
            status: OrderStatus.ORDERED,
            isLocked: false,
            isPaid: isCharged,
            note: order.note,
            lines: order.lines,
          },
          { now, timeZone, expectedPrices: order.expectedPrices },
        )
        if (isCharged) {
          await this.chargeBalance(
            transaction,
            { userId, orderId: id, amount: total, bookerId: userId },
            now,
          )
        }
        return { id, lowStock }
      },
      { isolationLevel: 'read committed' },
    )
  }

  // A sale at the counter: an order that is done, paid and locked at once, of the card's user or of nobody. A balance
  // method charges the card's user, booked by the staff user; a manual one is paid on the spot. Finds the card's user
  // before the transaction, which then locks the user's row before the bundles and the items, as place does, and makes
  // sure the card is still theirs. Resolves the user's balance after the sale, null without a user.
  async sell(
    staffUserId: number,
    sale: {
      paymentMethodId: number
      lines: RequestedOrderLine[]
      cardUid?: string
      // the prices the counter showed; left out, they are not checked
      expectedPrices?: ExpectedPrices
    },
    now: Date,
    // the party's zone, which the daily windows of the discounts are read in
    timeZone: string = DEFAULT_TIME_ZONE,
  ): Promise<{
    id: number
    balance: number | null
    isCharged: boolean
    lowStock: LowStockItem[]
  }> {
    const balances = new BalanceRepository(this.db)
    const userId = await (sale.cardUid === undefined
      ? null
      : balances.findUserIdByCard(sale.cardUid))
    if (sale.cardUid !== undefined && userId === null) {
      throw new OrderError(ErrorCodes.orderCardUnknown)
    }

    return await this.db.transaction(
      async (transaction) => {
        const kind = await this.findPaymentMethodKind(
          transaction,
          sale.paymentMethodId,
        )
        const isCharged = kind === PaymentMethodKind.BALANCE
        // a balance method charges the card's user
        if (isCharged && userId === null) {
          throw new OrderError(ErrorCodes.orderCardUnknown)
        }
        if (userId !== null) {
          await balances.lockUser(transaction, userId)
          // The card was looked up before the lock and may have gone to someone else meanwhile: a sale charges nobody
          // but the card's holder. The lock keeps the user from linking another card until the sale is stored.
          const holderId = await (sale.cardUid === undefined
            ? null
            : balances.findUserIdByCard(sale.cardUid, transaction))
          if (holderId !== userId) {
            throw new OrderError(ErrorCodes.orderCardUnknown)
          }
        }

        const { id, total, lowStock } = await this.insertPricedOrder(
          transaction,
          {
            userId,
            paymentMethodId: sale.paymentMethodId,
            status: OrderStatus.DONE,
            isLocked: true,
            isPaid: true,
            note: '',
            lines: sale.lines,
          },
          { now, timeZone, expectedPrices: sale.expectedPrices },
        )
        if (userId === null) {
          return { id, balance: null, isCharged: false, lowStock }
        }
        const balance = await (isCharged
          ? this.chargeBalance(
              transaction,
              { userId, orderId: id, amount: total, bookerId: staffUserId },
              now,
            )
          : balances.balanceOf(userId, transaction))
        return { id, isCharged, lowStock, balance }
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

  // The attendee cancels their own order while it is ordered and not locked, its stock goes back and a charge on the
  // balance is refunded. Locks the user's row and then the order's, as every change that may refund does
  // (lockOrderAndUser), so a cancel and the counter's change of the same order happen one after the other. Another
  // user's order is not found, so nobody learns which orders exist.
  async cancel(id: number, userId: number, now: Date): Promise<OrderMoney> {
    return await this.db.transaction(
      async (transaction) => {
        await new BalanceRepository(this.db).lockUser(transaction, userId)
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
        const refund = await this.refundCharge(
          transaction,
          { id, userId },
          userId,
          now,
        )
        // The attendee cancels without the counter, which is not there to hand the cash of a manual payment back: the
        // order keeps its paid flag, which the queue shows as cash owed until the counter hands it back and clears it.
        return await this.moneyOf(
          transaction,
          { id, userId, isPaid: order.isPaid },
          refund,
          true,
        )
      },
      { isolationLevel: 'read committed' },
    )
  }

  // The open orders of the given users, oldest first as the counter works on them, with what the next step needs. The
  // simulation tends only the orders of its own users, which the counter's first page may not hold once real ones
  // fill it.
  async findOpenOfUsers(
    userIds: readonly number[],
  ): Promise<{ id: number; status: OrderStatus; isPaid: boolean }[]> {
    if (!userIds.length) {
      return []
    }
    return await this.db
      .select({
        id: ordersTable.id,
        status: ordersTable.status,
        isPaid: ordersTable.isPaid,
      })
      .from(ordersTable)
      .where(
        and(
          inArray(ordersTable.userId, [...userIds]),
          inArray(ordersTable.status, OPEN_ORDER_STATUSES),
        ),
      )
      .orderBy(asc(ordersTable.createdAt), asc(ordersTable.id))
      .execute()
  }

  // A page of the counter's queue: the open orders oldest first, as they are to be prepared; the closed ones newest
  // status change first. A status narrows the scope, one outside of it finds nothing. The lockable orders are counted
  // over every page and status, since the lock catches all of them. A search narrows both further.
  async findPage(
    scope: OrderScope,
    status: OrderStatus | undefined,
    page: number,
    search?: string,
  ): Promise<AdminOrderListPayload> {
    const isOpen = scope === OrderScope.OPEN
    const scopeStatuses = isOpen ? OPEN_ORDER_STATUSES : CLOSED_ORDER_STATUSES
    const statuses =
      status === undefined
        ? scopeStatuses
        : scopeStatuses.filter((candidate) => candidate === status)
    const lockable = await this.countOrders(lockableOrder())
    if (!statuses.length) {
      return { orders: [], total: 0, lockable }
    }

    const where = and(
      inArray(ordersTable.status, statuses),
      searchedOrder(search),
    )
    const total = await this.countOrders(where)
    const entries = await this.findEntries(
      where,
      isOpen
        ? [asc(ordersTable.createdAt), asc(ordersTable.id)]
        : [desc(ordersTable.statusChangedAt), desc(ordersTable.id)],
      {
        limit: ADMIN_ORDERS_PAGE_SIZE,
        offset: (page - 1) * ADMIN_ORDERS_PAGE_SIZE,
      },
    )
    const orders = await this.withMoneyFacts(entries)
    return { orders, total, lockable }
  }

  // Adds to the entries what the counter's warnings need: when each order was last handed out, and what it has charged
  // on the balance and not been refunded yet
  private async withMoneyFacts(
    entries: readonly OrderEntry[],
  ): Promise<AdminOrderEntry[]> {
    if (!entries.length) {
      return []
    }
    const ids = entries.map((entry) => entry.id)
    const handouts = await this.db
      .select({ id: ordersTable.id, handedOutAt: ordersTable.handedOutAt })
      .from(ordersTable)
      .where(inArray(ordersTable.id, ids))
      .execute()
    const charges = await this.db
      .select({
        orderId: balanceTransactionsTable.orderId,
        net: centsOf(balanceTransactionsTable.amount),
      })
      .from(balanceTransactionsTable)
      .where(inArray(balanceTransactionsTable.orderId, ids))
      .groupBy(balanceTransactionsTable.orderId)
      .execute()
    const handedOutAtById = new Map(
      handouts.map((row) => [row.id, row.handedOutAt]),
    )
    const netById = new Map(charges.map((row) => [row.orderId, row.net]))
    return entries.map((entry) => ({
      ...entry,
      handedOutAt: handedOutAtById.get(entry.id)?.toISOString() ?? null,
      charged: Math.max(0, -(netById.get(entry.id) ?? 0)),
    }))
  }

  // The user who placed the order, null for an order without one or one that does not exist
  async findOwner(id: number): Promise<number | null> {
    const orders = await this.db
      .select({ userId: ordersTable.userId })
      .from(ordersTable)
      .where(eq(ordersTable.id, id))
      .execute()
    return orders[0]?.userId ?? null
  }

  // The counter moves the order to a status isOrderStatusChangeAllowed permits and learns the one it had before; a rejected order gives its stock back
  // and its charge on the balance, booked by the staff user. A rejected order that was paid at the counter by a manual
  // method instead (no charge on the balance) owes its user the cash: the change resolves the total as the cash to hand
  // back and clears paid, since the counter hands it back right then, as a refund clears it. Becoming done stamps when
  // the order was handed out, which going back to ready keeps. Locks the order's row before the items, as the cancel
  // does, so the attendee's cancel and the counter's change of the same order happen one after the other; a rejection
  // may refund, so it locks the user's row before (lockOrderAndUser). Resolves the money only for a final status.
  async updateStatus(
    id: number,
    status: OrderStatus,
    now: Date,
    staffUserId: number,
  ): Promise<{ from: OrderStatus; money: OrderMoney | null }> {
    return await this.db.transaction(
      async (transaction) => {
        const isFinal = isOrderFinal(status)
        const order = await (isFinal
          ? this.lockOrderAndUser(transaction, id)
          : this.lockOrder(transaction, id))
        if (!order) {
          throw new OrderError(ErrorCodes.notFound)
        }
        if (!isOrderStatusChangeAllowed(order.status, status)) {
          throw new OrderError(ErrorCodes.orderStatusInvalid)
        }

        const isHandedOut = status === OrderStatus.DONE
        await transaction
          .update(ordersTable)
          .set({
            status,
            statusChangedAt: now,
            ...(isHandedOut ? { handedOutAt: now } : {}),
          })
          .where(eq(ordersTable.id, id))
          .execute()
        if (!isFinal) {
          return { from: order.status, money: null }
        }

        await this.returnStock(
          transaction,
          await this.findStoredLines(transaction, id),
        )
        const refund = await this.refundCharge(
          transaction,
          { id, userId: order.userId },
          staffUserId,
          now,
        )
        const money = await this.moneyOf(
          transaction,
          { id, userId: order.userId, isPaid: order.isPaid },
          refund,
          status === OrderStatus.REJECTED,
        )
        if (money.cashToHandBack > 0) {
          await transaction
            .update(ordersTable)
            .set({ isPaid: false })
            .where(eq(ordersTable.id, id))
            .execute()
        }
        return { from: order.status, money }
      },
      { isolationLevel: 'read committed' },
    )
  }

  // Sets or clears the flag on an order of any status; false when there is no such order, true also for an order that
  // has the flag already. An order charged on the balance keeps its flag, which only its refund clears, so setting it
  // again is answered as done and only clearing it is refused; that goes by the order's own transactions, never by
  // the kind its payment method has today. Locks the order's row, so the flag changes before or after a refund, never
  // in between.
  async setPaid(id: number, isPaid: boolean): Promise<boolean> {
    return await this.db.transaction(
      async (transaction) => {
        const isLocked = await this.lockOrder(transaction, id)
        if (!isLocked) {
          return false
        }
        const net = await this.netOfTransactions(transaction, id)
        if (net < 0) {
          if (!isPaid) {
            throw new OrderError(ErrorCodes.orderPaidByBalance)
          }
          return true
        }

        await transaction
          .update(ordersTable)
          .set({ isPaid })
          .where(eq(ordersTable.id, id))
          .execute()
        return true
      },
      { isolationLevel: 'read committed' },
    )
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
    const isLockable = lockableOrder()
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

  // How many orders are still ordered or ready. Such an order may be paid at the counter or charged to a balance
  // already, so the archive counts it as open money, which the revenue of the done orders leaves out.
  async countOpen(): Promise<number> {
    return await this.countOrders(
      inArray(ordersTable.status, OPEN_ORDER_STATUSES),
    )
  }

  // Deletes the order with its lines. An order that is still ordered or ready gives its stock back and its charge on
  // the balance, booked by the staff user, as the order it paid for is gone; a rejected or canceled one did both when
  // it got that status. A done one was handed out, so it keeps its payment: deleting it tidies the queue, it does not
  // undo the sale. A counter sale the staff undoes at once (isRestocked) is undone in full even as a done order: its
  // items went back on the shelf and its charge goes back. Every delete but the one of a kept done order owes the cash
  // of a manual payment back, as a rejection does: an open order paid at the counter, or a canceled one whose paid flag
  // still says the counter owes its cash. Locks the user's row, the order's and then the items, as a rejection does.
  // Resolves the order's money, null when there is no such order.
  async remove(
    id: number,
    now: Date,
    staffUserId: number,
    isRestocked = false,
  ): Promise<OrderMoney | null> {
    return await this.db.transaction(
      async (transaction) => {
        const order = await this.lockOrderAndUser(transaction, id)
        if (!order) {
          return null
        }

        const isKept = order.status === OrderStatus.DONE && !isRestocked
        const isUndone =
          OPEN_ORDER_STATUSES.includes(order.status) ||
          (isRestocked && order.status === OrderStatus.DONE)
        if (isUndone) {
          await this.returnStock(
            transaction,
            await this.findStoredLines(transaction, id),
          )
        }
        // A rejected or canceled order was refunded when it got that status, so the refund here only books what is
        // still charged, which is the charge of an order whose user was deleted: the result tells it as skipped.
        const refund = await (isKept
          ? this.keptCharge(transaction, id)
          : this.refundCharge(
              transaction,
              { id, userId: order.userId },
              staffUserId,
              now,
            ))
        const money = await this.moneyOf(
          transaction,
          { id, userId: order.userId, isPaid: order.isPaid },
          refund,
          !isKept,
        )
        await transaction
          .delete(ordersTable)
          .where(eq(ordersTable.id, id))
          .execute()
        return money
      },
      { isolationLevel: 'read committed' },
    )
  }

  // How many of the given items the ordered, ready and done orders since the date hold, a bundle counted as the items
  // it held when it was ordered; an item nobody ordered has no entry
  async findSoldSince(
    itemIds: number[],
    since: Date,
  ): Promise<Map<number, number>> {
    if (!itemIds.length) {
      return new Map()
    }

    const lines = await this.db
      .select({
        itemId: orderItemsTable.itemId,
        name: orderItemsTable.name,
        quantity: orderItemsTable.quantity,
        contents: orderItemsTable.contents,
      })
      .from(orderItemsTable)
      .innerJoin(ordersTable, eq(ordersTable.id, orderItemsTable.orderId))
      .where(
        and(
          inArray(ordersTable.status, REPORTED_STATUSES),
          gte(ordersTable.createdAt, since),
        ),
      )
      .execute()

    const wanted = new Set(itemIds)
    return new Map(
      [...stockToReturn(lines)].filter(([itemId]) => wanted.has(itemId)),
    )
  }

  // What to buy in and prepare, and what came in: per item how many the ordered, ready and done orders hold, a bundle
  // counted as the items it held when it was ordered; per payment method the done orders, their total and how much of
  // it is unpaid, sorted by the method's name
  async report(): Promise<Omit<OrderReportPayload, 'balance'>> {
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

    // A bundle line counts as the items it held, so the report needs to know which of them still exist
    const contentItemIds = uniqueAscending(
      lines.flatMap(
        (line) => line.contents?.map((content) => content.itemId) ?? [],
      ),
    )
    const existingItems = await (contentItemIds.length
      ? this.db
          .select({ id: itemsTable.id })
          .from(itemsTable)
          .where(inArray(itemsTable.id, contentItemIds))
          .execute()
      : [])
    const existingItemIds = new Set(existingItems.map((item) => item.id))
    const itemLines = bundleLinesAsItems(lines, existingItemIds)

    const lineTotal = sql`${orderItemsTable.price} * ${orderItemsTable.quantity}`
    const lineGiven = sql`(${orderItemsTable.listPrice} - ${orderItemsTable.price}) * ${orderItemsTable.quantity}`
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
        discountGiven: sql<number>`sum(${lineGiven})`.mapWith(Number),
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

    const discounts = await this.discountsGiven(lineGiven)

    return {
      itemTotals: itemTotals(itemLines),
      revenue,
      discounts,
      totalGiven: discounts.reduce((sum, { given }) => sum + given, 0),
    }
  }

  // What each discount took off the list prices of the done orders, by the discount's name of today, and the lines of
  // the deleted discounts in one row with the id null and an empty name, last. A line was discounted when it costs
  // less than its list price; its discount's id turned null when the discount was deleted.
  private async discountsGiven(lineGiven: SQL): Promise<DiscountGiven[]> {
    const rows = await this.db
      .select({
        id: discountsTable.id,
        name: discountsTable.name,
        count: sql<number>`sum(${orderItemsTable.quantity})`.mapWith(Number),
        given: sql<number>`sum(${lineGiven})`.mapWith(Number),
      })
      .from(orderItemsTable)
      .innerJoin(ordersTable, eq(ordersTable.id, orderItemsTable.orderId))
      .leftJoin(
        discountsTable,
        eq(discountsTable.id, orderItemsTable.discountId),
      )
      .where(
        and(
          eq(ordersTable.status, OrderStatus.DONE),
          sql`${orderItemsTable.listPrice} > ${orderItemsTable.price}`,
        ),
      )
      .groupBy(discountsTable.id, discountsTable.name)
      .execute()

    return rows
      .map(({ id, name, ...given }) => ({ id, name: name ?? '', ...given }))
      .sort((a, b) => {
        if (a.id === null || b.id === null) {
          return a.id === null ? 1 : -1
        }
        return a.name.localeCompare(b.name, 'de') || a.id - b.id
      })
  }

  // Locks the order's row, so the changes of one order happen one after the other; undefined when there is no such
  // order
  private async lockOrder(transaction: Transaction, id: number) {
    const orders = await transaction
      .select({
        userId: ordersTable.userId,
        status: ordersTable.status,
        isLocked: ordersTable.isLocked,
        isPaid: ordersTable.isPaid,
      })
      .from(ordersTable)
      .where(eq(ordersTable.id, id))
      .for('update')
      .execute()
    return orders.at(0)
  }

  // Locks the row of the order's user and then the order's row, as every change that may refund does: the refund's
  // foreign key locks the user's row, which a place of the same user holds while it waits for the items this change
  // holds. Reads the order's user without a lock first. An order's user only ever changes to null, when the user is
  // deleted, so once the user's row is locked the order keeps that user; a user deleted before leaves the order without
  // one, which gets no refund. Undefined when there is no such order.
  private async lockOrderAndUser(transaction: Transaction, id: number) {
    const orders = await transaction
      .select({ userId: ordersTable.userId })
      .from(ordersTable)
      .where(eq(ordersTable.id, id))
      .execute()
    const userId = orders.at(0)?.userId ?? null

    let lockedUserId: number | null = null
    if (userId !== null) {
      try {
        await new BalanceRepository(this.db).lockUser(transaction, userId)
        lockedUserId = userId
      } catch (error) {
        // deleted after the read
        const isDeleted =
          error instanceof OrderError && error.code === ErrorCodes.notFound
        if (!isDeleted) {
          throw error
        }
      }
    }

    const order = await this.lockOrder(transaction, id)
    return (
      order && {
        ...order,
        userId: order.userId === lockedUserId ? lockedUserId : null,
      }
    )
  }

  // The kind of the payment method, which must be on offer
  private async findPaymentMethodKind(
    transaction: Transaction,
    paymentMethodId: number,
  ): Promise<PaymentMethodKind> {
    const paymentMethods = await transaction
      .select({ kind: paymentMethodsTable.kind })
      .from(paymentMethodsTable)
      .where(
        and(
          eq(paymentMethodsTable.id, paymentMethodId),
          eq(paymentMethodsTable.isActive, true),
        ),
      )
      .execute()
    if (!paymentMethods.length) {
      throw new OrderError(ErrorCodes.orderPaymentMethodUnavailable)
    }
    return paymentMethods[0].kind
  }

  // Stores the order with its lines priced from the catalog of this moment and takes the stock of its items. Locks the
  // bundles' rows and then the items' rows in ascending id, the order the catalog's bundle changes lock them in, so
  // orders at once can't take more than the stock, and a bundle can't change in between. The caller locked the user's
  // row before. Resolves the order's id and total, and the items the order took below their minimum stock for the first
  // time since they were last restocked: those get their flag set here, so the staff is told once.
  private async insertPricedOrder(
    transaction: Transaction,
    order: {
      userId: number | null
      paymentMethodId: number
      status: OrderStatus
      isLocked: boolean
      isPaid: boolean
      note: string
      lines: RequestedOrderLine[]
    },
    pricing: Omit<OrderPricing, 'discounts'>,
  ): Promise<{ id: number; total: number; lowStock: LowStockItem[] }> {
    const { now } = pricing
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
    const items = await (itemIds.length
      ? transaction
          .select({
            id: itemsTable.id,
            name: itemsTable.name,
            price: itemsTable.price,
            stock: itemsTable.stock,
            minStock: itemsTable.minStock,
            restockAlertedAt: itemsTable.restockAlertedAt,
            isActive: itemsTable.isActive,
          })
          .from(itemsTable)
          .where(inArray(itemsTable.id, itemIds))
          .orderBy(asc(itemsTable.id))
          .for('update')
          .execute()
      : [])

    // The tags and the discounts are read in the transaction without a lock: a discount changed at the same moment
    // prices the order as it was or as it is, and the prices the client showed catch the difference.
    const tags = await (itemIds.length
      ? transaction
          .select({
            itemId: itemTagAssociationsTable.itemId,
            itemTagId: itemTagAssociationsTable.itemTagId,
          })
          .from(itemTagAssociationsTable)
          .where(inArray(itemTagAssociationsTable.itemId, itemIds))
          .execute()
      : [])
    const tagIdsOf = (itemId: number) =>
      tags.filter((tag) => tag.itemId === itemId).map((tag) => tag.itemTagId)
    const discounts = await new DiscountsRepository(this.db).findCurrent(
      now,
      transaction,
    )

    const { lines, demand } = priceOrder(
      order.lines,
      items.map((item) => ({ ...item, tagIds: tagIdsOf(item.id) })),
      bundles,
      { ...pricing, discounts },
    )

    const lowStock: LowStockItem[] = []
    for (const item of items) {
      const { id, name, stock } = item
      const quantity = demand.get(id)
      if (stock === null || quantity === undefined) {
        continue
      }
      // The rows are locked, so the stock read above is the one the update subtracts from.
      const left = stock - quantity
      const isShort = isNewShortage(item, left)
      const result = await transaction
        .update(itemsTable)
        .set({
          stock: sql`${itemsTable.stock} - ${quantity}`,
          ...(isShort ? { restockAlertedAt: now } : {}),
        })
        .where(and(eq(itemsTable.id, id), gte(itemsTable.stock, quantity)))
        .execute()
      if (!result[0].affectedRows) {
        throw new OrderError(ErrorCodes.orderOutOfStock)
      }
      if (isShort) {
        lowStock.push({ id, name, stock: left })
      }
    }

    const id = await this.insertOrder(transaction, order, now)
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
          listPrice: line.listPrice,
          discountId: line.discountId,
          quantity: line.quantity,
          contents: line.contents,
        })),
      )
      .execute()
    return { id, total: orderTotal(lines), lowStock }
  }

  // Stores the order's row and resolves its id. The payment method was found on offer without a lock, so the admin may
  // have deleted it since (no order used it yet), which the foreign key refuses: that is a method no longer on offer.
  private async insertOrder(
    transaction: Transaction,
    order: {
      userId: number | null
      paymentMethodId: number
      status: OrderStatus
      isLocked: boolean
      isPaid: boolean
      note: string
    },
    now: Date,
  ): Promise<number> {
    try {
      const [{ id }] = await transaction
        .insert(ordersTable)
        .values({
          userId: order.userId,
          paymentMethodId: order.paymentMethodId,
          status: order.status,
          isLocked: order.isLocked,
          isPaid: order.isPaid,
          note: order.note,
          createdAt: now,
          statusChangedAt: now,
          // a counter sale is handed out as it is stored
          handedOutAt: order.status === OrderStatus.DONE ? now : null,
        })
        .$returningId()
      return id
    } catch (error) {
      if (isMissingReference(error, PAYMENT_METHOD_FOREIGN_KEY)) {
        throw new OrderError(ErrorCodes.orderPaymentMethodUnavailable)
      }
      throw error
    }
  }

  // Pays the order from the user's balance with a payment the booker booked; refused when the balance is below the
  // amount. A free order books nothing, so the history shows no payment of 0; with no transaction it is refunded
  // nothing and setPaid may change its flag, which moves no money either. It costs nothing, so a balance below 0 (a
  // host's after a canceled food run) doesn't refuse it. The caller locked the user's row, so no other booking of the
  // user changes the balance before this transaction ends. Resolves the balance after the payment.
  private async chargeBalance(
    transaction: Transaction,
    payment: {
      userId: number
      orderId: number
      amount: number
      bookerId: number
    },
    now: Date,
  ): Promise<number> {
    const balance = await new BalanceRepository(this.db).balanceOf(
      payment.userId,
      transaction,
    )
    if (payment.amount === 0) {
      return balance
    }
    if (balance < payment.amount) {
      throw new OrderError(ErrorCodes.orderBalanceInsufficient)
    }

    await transaction
      .insert(balanceTransactionsTable)
      .values({
        userId: payment.userId,
        amount: -payment.amount,
        kind: BalanceTransactionKind.PAYMENT,
        orderId: payment.orderId,
        createdByUserId: payment.bookerId,
        createdAt: now,
      })
      .execute()
    return balance - payment.amount
  }

  // Gives the user what the order's transactions took from their balance, booked by the booker, and clears paid. Goes
  // by the transactions, never by the kind the payment method has today, so an order is refunded what it was charged,
  // and once: after the refund its transactions come to 0. An order without a user, whose user was deleted, gets
  // nothing, which the result tells as skipped. The caller locked the user's row and then the order's
  // (lockOrderAndUser), so the balance read here is the one the refund adds to.
  private async refundCharge(
    transaction: Transaction,
    order: { id: number; userId: number | null },
    bookerId: number,
    now: Date,
  ): Promise<OrderRefund> {
    const net = await this.netOfTransactions(transaction, order.id)
    if (net >= 0) {
      return { status: 'none' }
    }
    if (order.userId === null) {
      return { status: 'skipped', amount: -net }
    }

    const from = await new BalanceRepository(this.db).balanceOf(
      order.userId,
      transaction,
    )
    await transaction
      .insert(balanceTransactionsTable)
      .values({
        userId: order.userId,
        amount: -net,
        kind: BalanceTransactionKind.REFUND,
        orderId: order.id,
        createdByUserId: bookerId,
        createdAt: now,
      })
      .execute()
    await transaction
      .update(ordersTable)
      .set({ isPaid: false })
      .where(eq(ordersTable.id, order.id))
      .execute()
    return {
      status: 'refunded',
      amount: -net,
      balance: { from, to: from - net },
    }
  }

  // What a delete that leaves the order's charge on the balance keeps of it
  private async keptCharge(
    transaction: Transaction,
    orderId: number,
  ): Promise<OrderRefund> {
    const net = await this.netOfTransactions(transaction, orderId)
    return net < 0 ? { status: 'kept', amount: -net } : { status: 'none' }
  }

  // The order's total from its stored lines
  private async totalOf(
    transaction: Transaction,
    orderId: number,
  ): Promise<number> {
    const lines = await transaction
      .select({
        price: orderItemsTable.price,
        quantity: orderItemsTable.quantity,
      })
      .from(orderItemsTable)
      .where(eq(orderItemsTable.orderId, orderId))
      .execute()
    return orderTotal(lines)
  }

  // The money of the order for the audit log, read before a delete removes the order. An order that the change undoes
  // (isUndone) and that is paid without a charge on the balance, which a refund would have cleared, was paid at the
  // counter by a manual method: its total is the cash the counter owes the user.
  private async moneyOf(
    transaction: Transaction,
    order: { id: number; userId: number | null; isPaid: boolean },
    refund: OrderRefund,
    isUndone: boolean,
  ): Promise<OrderMoney> {
    const paymentMethods = await transaction
      .select({ id: paymentMethodsTable.id, name: paymentMethodsTable.name })
      .from(ordersTable)
      .innerJoin(
        paymentMethodsTable,
        eq(paymentMethodsTable.id, ordersTable.paymentMethodId),
      )
      .where(eq(ordersTable.id, order.id))
      .execute()
    // The caller holds the order's row locked, and its payment method can't be deleted while an order uses it, so
    // the fallback never shows; it only keeps the type honest.
    const paymentMethod = paymentMethods.at(0) ?? { id: 0, name: '' }
    const total = await this.totalOf(transaction, order.id)
    return {
      orderId: order.id,
      userId: order.userId,
      total,
      paymentMethod,
      refund,
      cashToHandBack:
        isUndone && order.isPaid && refund.status === 'none' ? total : 0,
    }
  }

  // The sum of the order's payments and refunds: below 0 while it is charged on the balance, 0 otherwise
  private async netOfTransactions(
    transaction: Transaction,
    orderId: number,
  ): Promise<number> {
    const [{ net }] = await transaction
      .select({ net: centsOf(balanceTransactionsTable.amount) })
      .from(balanceTransactionsTable)
      .where(eq(balanceTransactionsTable.orderId, orderId))
      .execute()
    return net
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

  private async countOrders(where: SQL | undefined): Promise<number> {
    const rows = await this.db
      .select({ total: count() })
      .from(ordersTable)
      // the search compares the user's names, so the count joins them as the page does
      .leftJoin(usersTable, eq(usersTable.id, ordersTable.userId))
      .where(where)
      .execute()
    return rows[0]?.total ?? 0
  }

  // The orders with their payment method, their user (null once deleted) and their lines in the order they were
  // placed, all of them or one page
  private async findEntries(
    where: SQL | undefined,
    orderBy: SQL[],
    page?: { limit: number; offset: number },
  ): Promise<OrderEntry[]> {
    const query = this.db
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
      .$dynamic()
    const orders = await (
      page ? query.limit(page.limit).offset(page.offset) : query
    ).execute()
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
    const linesByOrder = groupLinesByOrder(lines)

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
      const quantity = returned.get(id)
      if (quantity === undefined) {
        continue
      }
      await transaction
        .update(itemsTable)
        // capped like a restock, so the item's form can still save the stock
        .set({
          stock: sql`least(${itemsTable.stock} + ${quantity}, ${ORDER_STOCK_MAX})`,
        })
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

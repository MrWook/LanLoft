import type { MySql2Database } from 'drizzle-orm/mysql2'
import {
  type SQLWrapper,
  asc,
  desc,
  eq,
  inArray,
  isNotNull,
  ne,
  or,
  sql,
} from 'drizzle-orm'
import balanceCardsTable from '../schema/orders/balanceCards'
import balanceTransactionsTable from '../schema/orders/balanceTransactions'
import usersTable from '../schema/users'
import isDuplicateEntry from '../isDuplicateEntry'
import OrderError from '../../services/orders/OrderError'
import uniqueAscending from '../../helper/uniqueAscending'
import { ErrorCodes } from '../../fastify/errors/customErrors'
import {
  BalanceTransactionKind,
  normalizeCardUid,
} from '@repo/shared/src/api/general/orders/orderTypes'
import { UserStatus } from '@repo/shared/src/api/typeList.schema'
import type {
  BalanceTransaction,
  OwnBalancePayload,
} from '@repo/shared/src/api/general/orders/balance.schema'
import type {
  BalanceAccount,
  BalanceAccountDetails,
} from '@repo/shared/src/api/admin/orders/adminBalance.schema'

type Transaction = Parameters<Parameters<MySql2Database['transaction']>[0]>[0]

// How many of the latest transactions an account shows. The archive of a party deletes every transaction, so the
// history covers one weekend, where an attendee rarely books more; the card lists them in a scrolling box.
const TRANSACTIONS_SHOWN = 50

// The sum of cents, 0 for no rows; the database sums into a decimal, which the driver hands over as a string
export const centsOf = (amounts: SQLWrapper) =>
  sql<number>`coalesce(sum(${amounts}), 0)`.mapWith(Number)

// A user's balance is the sum of their transactions: a top-up and a refund add to it, a payout and a payment take from
// it. Whatever changes it locks the user's row first (lockUser) and reads the balance after that, so bookings of the
// same user happen one after the other and no payment takes more than the balance holds. A balance can still go below
// 0: canceling a food run takes the credit back from a host who may have spent it already.
class BalanceRepository {
  constructor(protected db: MySql2Database) {}

  // 0 for a user without transactions. Within a transaction, pass it to read what that transaction sees.
  async balanceOf(
    userId: number,
    db: MySql2Database | Transaction = this.db,
  ): Promise<number> {
    const [{ balance }] = await db
      .select({ balance: centsOf(balanceTransactionsTable.amount) })
      .from(balanceTransactionsTable)
      .where(eq(balanceTransactionsTable.userId, userId))
      .execute()
    return balance
  }

  // The attendee's own balance, whether a card is linked and the latest transactions, newest first
  async findOwn(userId: number): Promise<OwnBalancePayload> {
    const cards = await this.db
      .select({ uid: balanceCardsTable.uid })
      .from(balanceCardsTable)
      .where(eq(balanceCardsTable.userId, userId))
      .execute()
    const balance = await this.balanceOf(userId)
    const transactions = await this.findTransactions(userId)
    return { balance, hasCard: cards.length > 0, transactions }
  }

  // The active users with the card and the balance, sorted by username. A registered, blocked or deleted user is
  // listed only while money is left on their balance, so the cashier can still pay it out.
  async findAccounts(): Promise<BalanceAccount[]> {
    const balance = centsOf(balanceTransactionsTable.amount)
    return await this.db
      .select({
        userId: usersTable.id,
        username: usersTable.username,
        cardUid: balanceCardsTable.uid,
        balance,
      })
      .from(usersTable)
      .leftJoin(balanceCardsTable, eq(balanceCardsTable.userId, usersTable.id))
      .leftJoin(
        balanceTransactionsTable,
        eq(balanceTransactionsTable.userId, usersTable.id),
      )
      .groupBy(
        usersTable.id,
        usersTable.username,
        usersTable.status,
        balanceCardsTable.uid,
      )
      .having(or(eq(usersTable.status, UserStatus.ACTIVE), ne(balance, 0)))
      .orderBy(asc(usersTable.username), asc(usersTable.id))
      .execute()
  }

  // One user with the latest transactions; null when there is no such user
  async findAccount(userId: number): Promise<BalanceAccountDetails | null> {
    const users = await this.db
      .select({
        userId: usersTable.id,
        username: usersTable.username,
        cardUid: balanceCardsTable.uid,
      })
      .from(usersTable)
      .leftJoin(balanceCardsTable, eq(balanceCardsTable.userId, usersTable.id))
      .where(eq(usersTable.id, userId))
      .execute()
    if (!users.length) {
      return null
    }

    const balance = await this.balanceOf(userId)
    const transactions = await this.findTransactions(userId)
    return { ...users[0], balance, transactions }
  }

  // The user holding the card, whatever the notation of the uid; null for an invalid or unknown uid. Within a
  // transaction, pass it to read what that transaction sees.
  async findUserIdByCard(
    uid: string,
    db: MySql2Database | Transaction = this.db,
  ): Promise<number | null> {
    const normalized = normalizeCardUid(uid)
    if (normalized === null) {
      return null
    }

    const cards = await db
      .select({ userId: balanceCardsTable.userId })
      .from(balanceCardsTable)
      .where(eq(balanceCardsTable.uid, normalized))
      .execute()
    return cards[0]?.userId ?? null
  }

  // Gives the user the card in place of the one they had. Linking the card they hold changes nothing; a card of another
  // user is refused. Locks the user's row, so a user's links happen one after the other; the key on the uid decides
  // between two users linking the same card at once.
  async linkCard(userId: number, uid: string, now: Date): Promise<void> {
    const normalized = normalizeCardUid(uid)
    if (normalized === null) {
      throw new OrderError(ErrorCodes.orderCardInvalid)
    }

    await this.db.transaction(
      async (transaction) => {
        await this.lockUser(transaction, userId)

        const holders = await transaction
          .select({ userId: balanceCardsTable.userId })
          .from(balanceCardsTable)
          .where(eq(balanceCardsTable.uid, normalized))
          .execute()
        if (holders.length) {
          if (holders[0].userId === userId) {
            return
          }
          throw new OrderError(ErrorCodes.orderCardTaken)
        }

        await transaction
          .delete(balanceCardsTable)
          .where(eq(balanceCardsTable.userId, userId))
          .execute()
        try {
          await transaction
            .insert(balanceCardsTable)
            .values({ uid: normalized, userId, linkedAt: now })
            .execute()
        } catch (error) {
          if (isDuplicateEntry(error, 'PRIMARY')) {
            throw new OrderError(ErrorCodes.orderCardTaken)
          }
          throw error
        }
      },
      { isolationLevel: 'read committed' },
    )
  }

  // False when the user had no card
  async unlinkCard(userId: number): Promise<boolean> {
    const result = await this.db
      .delete(balanceCardsTable)
      .where(eq(balanceCardsTable.userId, userId))
      .execute()
    return result[0].affectedRows > 0
  }

  // The counter takes cash in (top-up) or hands it back (payout) and the transaction records who did it. A payout above
  // the balance is refused. Resolves the new balance.
  async book(
    userId: number,
    kind: BalanceTransactionKind.TOP_UP | BalanceTransactionKind.PAYOUT,
    amount: number,
    staffUserId: number,
    now: Date,
  ): Promise<number> {
    return await this.db.transaction(
      async (transaction) => {
        await this.lockUser(transaction, userId)

        const balance = await this.balanceOf(userId, transaction)
        const isPayout = kind === BalanceTransactionKind.PAYOUT
        if (isPayout && amount > balance) {
          throw new OrderError(ErrorCodes.orderBalanceInsufficient)
        }
        const signedAmount = isPayout ? -amount : amount

        await transaction
          .insert(balanceTransactionsTable)
          .values({
            userId,
            amount: signedAmount,
            kind,
            orderId: null,
            createdByUserId: staffUserId,
            createdAt: now,
          })
          .execute()
        return balance + signedAmount
      },
      { isolationLevel: 'read committed' },
    )
  }

  // What the report shows, in cents: what came in as top-ups and went out as payouts, what the payments took without the
  // refunds, what the users still hold and what the users below 0 owe. The last two add up the balances per user, as a
  // debt would otherwise hide the same amount another user holds. The transactions of a deleted user count in the first
  // three but not in the last two, as that money no longer belongs to anyone.
  async totals(): Promise<{
    topUps: number
    payouts: number
    spent: number
    outstanding: number
    debt: number
  }> {
    const { kind, amount, userId } = balanceTransactionsTable
    const [flows] = await this.db
      .select({
        topUps: centsOf(
          sql`case when ${kind} = ${BalanceTransactionKind.TOP_UP} then ${amount} else 0 end`,
        ),
        payouts: centsOf(
          sql`case when ${kind} = ${BalanceTransactionKind.PAYOUT} then -${amount} else 0 end`,
        ),
        spent: centsOf(
          sql`case when ${kind} in (${BalanceTransactionKind.PAYMENT}, ${BalanceTransactionKind.REFUND}) then -${amount} else 0 end`,
        ),
      })
      .from(balanceTransactionsTable)
      .execute()
    const balances = this.db
      .select({ balance: sql<number>`sum(${amount})`.as('balance') })
      .from(balanceTransactionsTable)
      .where(isNotNull(userId))
      .groupBy(userId)
      .as('balances')
    const [held] = await this.db
      .select({
        outstanding: centsOf(
          sql`case when ${balances.balance} > 0 then ${balances.balance} else 0 end`,
        ),
        debt: centsOf(
          sql`case when ${balances.balance} < 0 then -${balances.balance} else 0 end`,
        ),
      })
      .from(balances)
      .execute()
    return { ...flows, ...held }
  }

  // Locks the user's row, the first lock of every transaction that changes a balance: the user, then the order, the
  // bundles and the items, each in ascending id. Refuses a user that does not exist.
  async lockUser(transaction: Transaction, userId: number): Promise<void> {
    const users = await transaction
      .select({ id: usersTable.id })
      .from(usersTable)
      .where(eq(usersTable.id, userId))
      .for('update')
      .execute()
    if (!users.length) {
      throw new OrderError(ErrorCodes.notFound)
    }
  }

  // Locks the rows of several users, as a transaction that books for all of them does before anything else. Every caller
  // locks in ascending id, so two of them sharing users wait for each other instead of deadlocking; a single statement
  // locks the rows in the order it reads them, which ORDER BY makes the ascending one. A user that does not exist is
  // skipped, as a deleted one has nothing left to book.
  async lockUsers(transaction: Transaction, userIds: number[]): Promise<void> {
    const ids = uniqueAscending(userIds)
    if (!ids.length) {
      return
    }
    await transaction
      .select({ id: usersTable.id })
      .from(usersTable)
      .where(inArray(usersTable.id, ids))
      .orderBy(asc(usersTable.id))
      .for('update')
      .execute()
  }

  // The latest transactions of the user, newest first
  private async findTransactions(
    userId: number,
  ): Promise<BalanceTransaction[]> {
    const transactions = await this.db
      .select({
        id: balanceTransactionsTable.id,
        kind: balanceTransactionsTable.kind,
        amount: balanceTransactionsTable.amount,
        orderId: balanceTransactionsTable.orderId,
        foodRunId: balanceTransactionsTable.foodRunId,
        createdAt: balanceTransactionsTable.createdAt,
      })
      .from(balanceTransactionsTable)
      .where(eq(balanceTransactionsTable.userId, userId))
      .orderBy(
        desc(balanceTransactionsTable.createdAt),
        desc(balanceTransactionsTable.id),
      )
      .limit(TRANSACTIONS_SHOWN)
      .execute()
    return transactions.map(({ createdAt, ...transaction }) => ({
      ...transaction,
      createdAt: createdAt.toISOString(),
    }))
  }
}

export default BalanceRepository

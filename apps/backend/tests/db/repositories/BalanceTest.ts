import { asc, eq, inArray } from 'drizzle-orm'
import BalanceRepository from '../../../src/db/repository/Balance'
import balanceCardsTable, {
  BalanceCardsTable,
} from '../../../src/db/schema/orders/balanceCards'
import balanceTransactionsTable, {
  BalanceTransactionsTable,
} from '../../../src/db/schema/orders/balanceTransactions'
import { BalanceTransactionKind } from '@repo/shared/src/api/general/orders/orderTypes'

class BalanceTestRepository extends BalanceRepository {
  // The amount is signed: a top-up and a refund are positive, a payout and a payment negative
  async seedTransaction(
    userId: number,
    amount: number,
    kind: BalanceTransactionKind = BalanceTransactionKind.TOP_UP,
    orderId: number | null = null,
    createdAt = new Date(),
  ): Promise<number> {
    const [{ id }] = await this.db
      .insert(balanceTransactionsTable)
      .values({ userId, amount, kind, orderId, createdAt })
      .$returningId()
    return id
  }

  // The user's transactions as they are stored, oldest first
  async findTransactionsOf(
    userId: number,
  ): Promise<BalanceTransactionsTable[]> {
    return await this.db
      .select()
      .from(balanceTransactionsTable)
      .where(eq(balanceTransactionsTable.userId, userId))
      .orderBy(asc(balanceTransactionsTable.id))
      .execute()
  }

  async findTransaction(id: number): Promise<BalanceTransactionsTable | null> {
    const transactions = await this.db
      .select()
      .from(balanceTransactionsTable)
      .where(eq(balanceTransactionsTable.id, id))
      .execute()
    return transactions[0] ?? null
  }

  async findCardOf(userId: number): Promise<BalanceCardsTable | null> {
    const cards = await this.db
      .select()
      .from(balanceCardsTable)
      .where(eq(balanceCardsTable.userId, userId))
      .execute()
    return cards[0] ?? null
  }

  // Before the users: the transactions of a deleted user stay, without the user
  async deleteTransactionsOf(userIds: number[]): Promise<void> {
    if (userIds.length) {
      await this.db
        .delete(balanceTransactionsTable)
        .where(inArray(balanceTransactionsTable.userId, userIds))
        .execute()
    }
  }

  // The transactions that outlived their user
  async deleteTransactions(ids: number[]): Promise<void> {
    if (ids.length) {
      await this.db
        .delete(balanceTransactionsTable)
        .where(inArray(balanceTransactionsTable.id, ids))
        .execute()
    }
  }

  async deleteCardsOf(userIds: number[]): Promise<void> {
    if (userIds.length) {
      await this.db
        .delete(balanceCardsTable)
        .where(inArray(balanceCardsTable.userId, userIds))
        .execute()
    }
  }
}

export default BalanceTestRepository

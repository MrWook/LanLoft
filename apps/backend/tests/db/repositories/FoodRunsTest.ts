import { asc, eq, inArray } from 'drizzle-orm'
import FoodRunRepository from '../../../src/db/repository/FoodRuns'
import foodRunsTable, {
  FoodRunsTable,
} from '../../../src/db/schema/foodRuns/foodRuns'
import foodRunMenuItemsTable, {
  FoodRunMenuItemsTable,
} from '../../../src/db/schema/foodRuns/foodRunMenuItems'
import foodRunParticipantsTable, {
  FoodRunParticipantsTable,
} from '../../../src/db/schema/foodRuns/foodRunParticipants'
import foodRunLinesTable, {
  FoodRunLinesTable,
} from '../../../src/db/schema/foodRuns/foodRunLines'
import balanceTransactionsTable, {
  BalanceTransactionsTable,
} from '../../../src/db/schema/orders/balanceTransactions'

class FoodRunsTestRepository extends FoodRunRepository {
  async findRun(id: number): Promise<FoodRunsTable | null> {
    const runs = await this.db
      .select()
      .from(foodRunsTable)
      .where(eq(foodRunsTable.id, id))
      .execute()
    return runs[0] ?? null
  }

  // The menu of the run in the order it was created
  async findMenu(foodRunId: number): Promise<FoodRunMenuItemsTable[]> {
    return await this.db
      .select()
      .from(foodRunMenuItemsTable)
      .where(eq(foodRunMenuItemsTable.foodRunId, foodRunId))
      .orderBy(asc(foodRunMenuItemsTable.id))
      .execute()
  }

  async findParticipants(
    foodRunId: number,
  ): Promise<FoodRunParticipantsTable[]> {
    return await this.db
      .select()
      .from(foodRunParticipantsTable)
      .where(eq(foodRunParticipantsTable.foodRunId, foodRunId))
      .orderBy(asc(foodRunParticipantsTable.userId))
      .execute()
  }

  async findLines(foodRunId: number): Promise<FoodRunLinesTable[]> {
    return await this.db
      .select()
      .from(foodRunLinesTable)
      .where(eq(foodRunLinesTable.foodRunId, foodRunId))
      .orderBy(asc(foodRunLinesTable.id))
      .execute()
  }

  // The bookings of the run in the order they were made
  async findTransactionsOfRun(
    foodRunId: number,
  ): Promise<BalanceTransactionsTable[]> {
    return await this.db
      .select()
      .from(balanceTransactionsTable)
      .where(eq(balanceTransactionsTable.foodRunId, foodRunId))
      .orderBy(asc(balanceTransactionsTable.id))
      .execute()
  }

  // Before the users and the runs: the bookings would outlive both without their ids
  async deleteTransactionsOfRuns(foodRunIds: number[]): Promise<void> {
    if (foodRunIds.length) {
      await this.db
        .delete(balanceTransactionsTable)
        .where(inArray(balanceTransactionsTable.foodRunId, foodRunIds))
        .execute()
    }
  }

  // The lines go first: the cascade of the run may reach a menu item before its lines, which restrict its delete. The
  // menu and the participants go with the run.
  async deleteRuns(ids: number[]): Promise<void> {
    if (ids.length) {
      await this.db
        .delete(foodRunLinesTable)
        .where(inArray(foodRunLinesTable.foodRunId, ids))
        .execute()
      await this.db
        .delete(foodRunsTable)
        .where(inArray(foodRunsTable.id, ids))
        .execute()
    }
  }
}

export default FoodRunsTestRepository

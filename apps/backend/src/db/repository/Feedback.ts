import type { MySql2Database } from 'drizzle-orm/mysql2'
import { avg, count, eq } from 'drizzle-orm'
import type { FeedbackSummary } from '@repo/shared/src/api/admin/feedback/listFeedback.schema'
import type {
  FeedbackTable,
  FeedbackTableNew,
} from '../schema/independent/feedback'
import feedbackTable from '../schema/independent/feedback'

// AVG comes back as a decimal string, null without a value
const scaleSummary = (
  average: string | null | undefined,
  amount: number | undefined,
): FeedbackSummary['food'] => ({
  average:
    average === null || average === undefined
      ? null
      : Math.round(Number(average) * 10) / 10,
  count: amount ?? 0,
})

class FeedbackRepository {
  constructor(protected db: MySql2Database) {
    this.db = db
  }

  async findAll(): Promise<FeedbackTable[]> {
    return await this.db.select().from(feedbackTable).execute()
  }

  // The average of every scale over all rows in one query. COUNT of a column skips the nulls, as AVG does, so a scale
  // nobody rated has a count of 0 and no average.
  async summary(): Promise<FeedbackSummary> {
    const rows = await this.db
      .select({
        foodAverage: avg(feedbackTable.ratingFood),
        foodCount: count(feedbackTable.ratingFood),
        networkAverage: avg(feedbackTable.ratingNetwork),
        networkCount: count(feedbackTable.ratingNetwork),
        organisationAverage: avg(feedbackTable.ratingOrganisation),
        organisationCount: count(feedbackTable.ratingOrganisation),
        overallAverage: avg(feedbackTable.ratingOverall),
        overallCount: count(feedbackTable.ratingOverall),
      })
      .from(feedbackTable)
      .execute()
    const row = rows.at(0)
    return {
      food: scaleSummary(row?.foodAverage, row?.foodCount),
      network: scaleSummary(row?.networkAverage, row?.networkCount),
      organisation: scaleSummary(
        row?.organisationAverage,
        row?.organisationCount,
      ),
      overall: scaleSummary(row?.overallAverage, row?.overallCount),
    }
  }

  async findById(id: number): Promise<FeedbackTable | null> {
    const result = await this.db
      .select()
      .from(feedbackTable)
      .where(eq(feedbackTable.id, id))
      .execute()
    return result.length ? result[0] : null
  }

  async create(data: FeedbackTableNew): Promise<FeedbackTable> {
    const result = await this.db
      .insert(feedbackTable)
      .values(data)
      .$returningId()
    return {
      ...result[0],
      ...data,
      feedback: data.feedback ?? null,
      ratingFood: data.ratingFood ?? null,
      ratingNetwork: data.ratingNetwork ?? null,
      ratingOrganisation: data.ratingOrganisation ?? null,
      ratingOverall: data.ratingOverall ?? null,
      userId: data.userId ?? null,
      handledAt: data.handledAt ?? null,
    }
  }

  async update(
    id: number,
    data: Partial<FeedbackTableNew>,
  ): Promise<FeedbackTable | null> {
    await this.db
      .update(feedbackTable)
      .set(data)
      .where(eq(feedbackTable.id, id))
      .execute()
    return await this.findById(id)
  }

  async remove(id: number): Promise<boolean> {
    const result = await this.db
      .delete(feedbackTable)
      .where(eq(feedbackTable.id, id))
      .execute()
    return result[0].affectedRows > 0
  }
}

export default FeedbackRepository

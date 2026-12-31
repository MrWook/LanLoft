import FeedbackRepository from '../../../src/db/repository/Feedback'
import feedbackTable, {
  FeedbackTable,
} from '../../../src/db/schema/independent/feedback'
import { eq, gt } from 'drizzle-orm'

class FeedbackTestRepository extends FeedbackRepository {
  async seedEntry(overwriteEntry?: Partial<FeedbackTable>) {
    const values = {
      ip: '127.0.0.1',
      username: 'lan-user',
      feedback: 'super-lan',
      createdAt: new Date('2025-10-10T00:00:00.000Z'),
      ...overwriteEntry,
    }
    const result = await this.db.insert(feedbackTable).values(values).execute()

    return { ...values, id: result[0].insertId }
  }

  // The summary reads every row, so a spec of it starts from an empty table
  async clear() {
    await this.db.delete(feedbackTable).where(gt(feedbackTable.id, 0)).execute()
  }

  async deleteEntry(id: number) {
    await this.db
      .delete(feedbackTable)
      .where(eq(feedbackTable.id, id))
      .execute()
  }
}

export default FeedbackTestRepository

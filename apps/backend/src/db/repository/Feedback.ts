import type { MySql2Database } from 'drizzle-orm/mysql2'
import { eq } from 'drizzle-orm'
import type {
  FeedbackTable,
  FeedbackTableNew,
} from '../schema/independent/feedback'
import feedbackTable from '../schema/independent/feedback'

class FeedbackRepository {
  constructor(protected db: MySql2Database) {
    this.db = db
  }

  async findAll(): Promise<FeedbackTable[]> {
    return await this.db.select().from(feedbackTable).execute()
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

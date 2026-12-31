import { sql } from 'drizzle-orm'
import HelpDeskRepliesRepository from '../../../src/db/repository/HelpDeskReplies'
import helpDeskRepliesTable, {
  HelpDeskRepliesTableNew,
} from '../../../src/db/schema/independent/helpDeskReplies'

class HelpDeskRepliesTestRepository extends HelpDeskRepliesRepository {
  async seedEntry(overwriteEntry?: Partial<HelpDeskRepliesTableNew>) {
    const values = {
      language: 'de' as const,
      title: 'Title',
      text: 'Text',
      position: 0,
      ...overwriteEntry,
    }
    const result = await this.db
      .insert(helpDeskRepliesTable)
      .values(values)
      .execute()

    return { ...values, id: result[0].insertId }
  }

  async deleteAll() {
    // eslint-disable-next-line drizzle/enforce-delete-with-where
    await this.db.delete(helpDeskRepliesTable).execute()
  }

  // Unlike a delete, it leaves no delete-marked rows behind until the purge, whose record locks would make two locking
  // reads of the language wait for each other where the gap locks of an empty table don't.
  async truncate() {
    await this.db.execute(sql`TRUNCATE TABLE ${helpDeskRepliesTable}`)
  }
}

export default HelpDeskRepliesTestRepository

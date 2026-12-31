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
}

export default HelpDeskRepliesTestRepository

import MarkupContentRepository from '../../../src/db/repository/MarkupContent'
import markupContentTable, {
  MarkupContentTable,
} from '../../../src/db/schema/independent/markupContent'
import { eq } from 'drizzle-orm'
import { randomUUID } from 'node:crypto'

class MarkupContentTestRepository extends MarkupContentRepository {
  async seedEntry(overwriteEntry?: Partial<MarkupContentTable>) {
    const values = {
      // name and language are unique together
      name: randomUUID(),
      language: 'de',
      content: 'someContent',
      ...overwriteEntry,
    }
    const result = await this.db
      .insert(markupContentTable)
      .values(values)
      .execute()

    return { ...values, id: result[0].insertId }
  }

  async deleteEntry(id: number) {
    await this.db
      .delete(markupContentTable)
      .where(eq(markupContentTable.id, id))
      .execute()
  }
}

export default MarkupContentTestRepository

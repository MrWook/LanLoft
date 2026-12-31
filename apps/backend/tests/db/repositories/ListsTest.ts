import ListsRepository from '../../../src/db/repository/List'
import listsTable, {
  ListsTable,
  ListTypes,
} from '../../../src/db/schema/independent/list'
import { eq } from 'drizzle-orm'
import { randomUUID } from 'node:crypto'

class ListsTestRepository extends ListsRepository {
  async seedEntry(overwriteEntry?: Partial<ListsTable>) {
    const values = {
      type: ListTypes.RULE,
      language: 'de',
      text: randomUUID(),
      ...overwriteEntry,
    }
    const result = await this.db.insert(listsTable).values(values).execute()

    return { ...values, id: result[0].insertId }
  }

  async deleteEntry(id: number) {
    await this.db.delete(listsTable).where(eq(listsTable.id, id)).execute()
  }
}

export default ListsTestRepository

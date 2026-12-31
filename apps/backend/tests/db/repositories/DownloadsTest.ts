import DownloadsRepository from '../../../src/db/repository/Downloads'
import downloadsTable, {
  DownloadsTable,
} from '../../../src/db/schema/independent/downloads'
import { eq } from 'drizzle-orm'
import { randomUUID } from 'node:crypto'

class DownloadsTestRepository extends DownloadsRepository {
  async seedEntry(overwriteEntry?: Partial<DownloadsTable>) {
    const values = {
      name: randomUUID(),
      fileId: 1,
      imageId: 1,
      ...overwriteEntry,
    }
    const result = await this.db.insert(downloadsTable).values(values).execute()

    return { ...values, id: result[0].insertId }
  }

  async deleteEntry(id: number) {
    await this.db
      .delete(downloadsTable)
      .where(eq(downloadsTable.id, id))
      .execute()
  }
}

export default DownloadsTestRepository

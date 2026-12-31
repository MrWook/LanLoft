import FilesRepository from '../../../src/db/repository/Files'
import filesTable, {
  FilesTable,
} from '../../../src/db/schema/independent/files'
import { eq } from 'drizzle-orm'
import { randomUUID } from 'node:crypto'

class FilesTestRepository extends FilesRepository {
  async seedEntry(overwriteEntry?: Partial<FilesTable>) {
    const values = {
      name: randomUUID(),
      filePath: 'somePath',
      ...overwriteEntry,
    }
    const result = await this.db.insert(filesTable).values(values).execute()

    return { ...values, id: result[0].insertId }
  }

  async deleteEntry(id: number) {
    await this.db.delete(filesTable).where(eq(filesTable.id, id)).execute()
  }
}

export default FilesTestRepository

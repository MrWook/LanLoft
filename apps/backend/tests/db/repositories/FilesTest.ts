import FilesRepository from '../../../src/db/repository/Files'
import filesTable, {
  FilesTableNew,
} from '../../../src/db/schema/independent/files'
import { eq } from 'drizzle-orm'
import { randomUUID } from 'node:crypto'

class FilesTestRepository extends FilesRepository {
  async seedEntry(overwriteEntry?: Partial<FilesTableNew>) {
    const values = {
      name: randomUUID(),
      filePath: 'somePath',
      ...overwriteEntry,
    }
    const result = await this.db.insert(filesTable).values(values).execute()

    return { ...values, id: result[0].insertId }
  }

  async findMark(id: number): Promise<Date | null | undefined> {
    const rows = await this.db
      .select({ unreferencedSince: filesTable.unreferencedSince })
      .from(filesTable)
      .where(eq(filesTable.id, id))
    return rows.at(0)?.unreferencedSince
  }

  async deleteEntry(id: number) {
    await this.db.delete(filesTable).where(eq(filesTable.id, id)).execute()
  }
}

export default FilesTestRepository

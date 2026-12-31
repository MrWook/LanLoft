import type { MySql2Database } from 'drizzle-orm/mysql2'
import { eq } from 'drizzle-orm'
import type {
  FilesTable,
  FilesTableNew,
} from '@repo/shared/src/db/schema/independent/files'
import filesTable from '@repo/shared/src/db/schema/independent/files'

class FilesRepository {
  constructor(private db: MySql2Database) {
    this.db = db
  }

  async findAll(): Promise<FilesTable[]> {
    return await this.db.select().from(filesTable).execute()
  }

  async findById(id: number): Promise<FilesTable | null> {
    const result = await this.db
      .select()
      .from(filesTable)
      .where(eq(filesTable.id, id))
      .execute()
    return result.length ? result[0] : null
  }

  async findByName(name: string): Promise<FilesTable | null> {
    const result = await this.db
      .select()
      .from(filesTable)
      .where(eq(filesTable.name, name))
      .execute()
    return result.length ? result[0] : null
  }

  async create(data: FilesTableNew): Promise<FilesTable> {
    const result = await this.db.insert(filesTable).values(data).$returningId()
    return {
      ...result[0],
      ...data,
    }
  }

  async update(
    id: number,
    data: Partial<FilesTableNew>,
  ): Promise<FilesTable | null> {
    await this.db
      .update(filesTable)
      .set(data)
      .where(eq(filesTable.id, id))
      .execute()
    return await this.findById(id)
  }

  async remove(id: number): Promise<boolean> {
    const result = await this.db
      .delete(filesTable)
      .where(eq(filesTable.id, id))
      .execute()
    return result[0].affectedRows > 0
  }
}

export default FilesRepository

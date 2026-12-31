import type { MySql2Database } from 'drizzle-orm/mysql2'
import { and, eq } from 'drizzle-orm'
import listsTable, {
  ListsTable,
  ListsTableNew,
  ListTypes,
} from '../schema/independent/list'

class ListsRepository {
  constructor(protected db: MySql2Database) {
    this.db = db
  }

  async findAll(): Promise<ListsTable[]> {
    return await this.db.select().from(listsTable).execute()
  }

  async find(language: string, type: ListTypes): Promise<ListsTable[]> {
    return await this.db
      .select()
      .from(listsTable)
      .where(and(eq(listsTable.language, language), eq(listsTable.type, type)))
      .execute()
  }

  async findById(id: number): Promise<ListsTable | null> {
    const result = await this.db
      .select()
      .from(listsTable)
      .where(eq(listsTable.id, id))
      .execute()
    return result.length ? result[0] : null
  }

  async remove(id: number): Promise<boolean> {
    const result = await this.db
      .delete(listsTable)
      .where(eq(listsTable.id, id))
      .execute()
    return result[0].affectedRows > 0
  }

  async create(listEntry: ListsTableNew) {
    const result = await this.db
      .insert(listsTable)
      .values(listEntry)
      .$returningId()
    return result[0]
  }

  async update(id: number, listEntry: ListsTableNew): Promise<boolean> {
    const result = await this.db
      .update(listsTable)
      .set(listEntry)
      .where(eq(listsTable.id, id))
      .execute()
    return result[0].affectedRows > 0
  }
}

export default ListsRepository

import type { MySql2Database } from 'drizzle-orm/mysql2'
import { eq } from 'drizzle-orm'
import timetableTable, {
  TimetableTable,
  TimetableTableNew,
} from '../schema/independent/timetable'

class TimetableRepository {
  constructor(protected db: MySql2Database) {
    this.db = db
  }

  async findAll(): Promise<TimetableTable[]> {
    return await this.db.select().from(timetableTable).execute()
  }

  async findById(id: number): Promise<TimetableTable | null> {
    const result = await this.db
      .select()
      .from(timetableTable)
      .where(eq(timetableTable.id, id))
      .execute()

    return result.length ? result[0] : null
  }

  async remove(id: number): Promise<boolean> {
    const result = await this.db
      .delete(timetableTable)
      .where(eq(timetableTable.id, id))
      .execute()
    return result[0].affectedRows > 0
  }

  async create(listEntry: TimetableTableNew) {
    const result = await this.db
      .insert(timetableTable)
      .values(listEntry)
      .$returningId()
    return result[0]
  }

  async update(
    id: number,
    listEntry: Partial<TimetableTableNew>,
  ): Promise<boolean> {
    const result = await this.db
      .update(timetableTable)
      .set(listEntry)
      .where(eq(timetableTable.id, id))
      .execute()
    return result[0].affectedRows > 0
  }
}

export default TimetableRepository

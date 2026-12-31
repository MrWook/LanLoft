import type { MySql2Database } from 'drizzle-orm/mysql2'
import { eq } from 'drizzle-orm'
import timetableTable, {
  TimetableTableTable,
  TimetableTableTableNew,
} from '../schema/independent/timetable'

class TimetableRepository {
  constructor(private db: MySql2Database) {
    this.db = db
  }

  async findAll(): Promise<TimetableTableTable[]> {
    return await this.db.select().from(timetableTable).execute()
  }

  async find(): Promise<TimetableTableTable[]> {
    return await this.db.select().from(timetableTable).execute()
  }

  async remove(id: number) {
    await this.db
      .delete(timetableTable)
      .where(eq(timetableTable.id, id))
      .execute()
  }

  async create(listEntry: TimetableTableTableNew) {
    const result = await this.db
      .insert(timetableTable)
      .values(listEntry)
      .$returningId()
    return result[0]
  }

  async update(id: number, listEntry: TimetableTableTableNew) {
    await this.db
      .update(timetableTable)
      .set(listEntry)
      .where(eq(timetableTable.id, id))
  }
}

export default TimetableRepository

import type { MySql2Database } from 'drizzle-orm/mysql2'
import { eq } from 'drizzle-orm'
import timetableTable, {
  TimetableTable,
  TimetableTableNew,
} from '@repo/shared/src/db/schema/independent/timetable'

class TimetableRepository {
  constructor(private db: MySql2Database) {
    this.db = db
  }

  async findAll(): Promise<TimetableTable[]> {
    return await this.db.select().from(timetableTable).execute()
  }

  async find(): Promise<TimetableTable[]> {
    return await this.db.select().from(timetableTable).execute()
  }

  async remove(id: number) {
    await this.db
      .delete(timetableTable)
      .where(eq(timetableTable.id, id))
      .execute()
  }

  async create(listEntry: TimetableTableNew) {
    const result = await this.db
      .insert(timetableTable)
      .values(listEntry)
      .$returningId()
    return result[0]
  }

  async update(id: number, listEntry: TimetableTableNew) {
    await this.db
      .update(timetableTable)
      .set(listEntry)
      .where(eq(timetableTable.id, id))
  }
}

export default TimetableRepository

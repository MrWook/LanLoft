import TimetableRepository from '../../../src/db/repository/Timetable'
import timetableTable, {
  TimetableTable,
} from '../../../src/db/schema/independent/timetable'
import { eq } from 'drizzle-orm'

class TimetableTestRepository extends TimetableRepository {
  async seedEntry(overwriteEntry?: Partial<TimetableTable>) {
    const values = {
      title: 'someTimetableEntry',
      details: 'someDetails',
      start: new Date('2025-10-10T10:00:00.000Z'),
      end: new Date('2025-10-10T11:00:00.000Z'),
      ...overwriteEntry,
    }
    const result = await this.db.insert(timetableTable).values(values).execute()

    return { ...values, id: result[0].insertId }
  }

  async deleteEntry(id: number) {
    await this.db
      .delete(timetableTable)
      .where(eq(timetableTable.id, id))
      .execute()
  }
}

export default TimetableTestRepository

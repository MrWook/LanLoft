import { eq } from 'drizzle-orm'
import TimetableRemindersRepository from '../../../src/db/repository/TimetableReminders'
import timetableRemindersTable from '../../../src/db/schema/timetableReminders'

class TimetableRemindersTestRepository extends TimetableRemindersRepository {
  async findByTimetableId(timetableId: number) {
    return await this.db
      .select()
      .from(timetableRemindersTable)
      .where(eq(timetableRemindersTable.timetableId, timetableId))
      .execute()
  }
}

export default TimetableRemindersTestRepository

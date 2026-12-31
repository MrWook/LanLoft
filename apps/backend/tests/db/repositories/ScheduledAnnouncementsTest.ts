import { eq } from 'drizzle-orm'
import ScheduledAnnouncementsRepository from '../../../src/db/repository/ScheduledAnnouncements'
import scheduledAnnouncementsTable, {
  scheduledAnnouncementTargetsTable,
  type ScheduledAnnouncementsTableNew,
} from '../../../src/db/schema/scheduledAnnouncements'

class ScheduledAnnouncementsTestRepository extends ScheduledAnnouncementsRepository {
  async seedEntry(overwriteEntry?: Partial<ScheduledAnnouncementsTableNew>) {
    const values = {
      message: 'someScheduledAnnouncement',
      sendAt: new Date('2025-10-10T12:00:00.000Z'),
      createdAt: new Date('2025-10-10T10:00:00.000Z'),
      createdBy: null,
      ...overwriteEntry,
    }
    const result = await this.db
      .insert(scheduledAnnouncementsTable)
      .values(values)
      .execute()

    return { ...values, id: result[0].insertId }
  }

  async countTargetsOf(id: number) {
    const rows = await this.db
      .select()
      .from(scheduledAnnouncementTargetsTable)
      .where(eq(scheduledAnnouncementTargetsTable.scheduledAnnouncementId, id))
      .execute()
    return rows.length
  }
}

export default ScheduledAnnouncementsTestRepository

import AnnouncementsRepository from '../../../src/db/repository/Announcements'
import announcementsTable, {
  AnnouncementsTable,
} from '../../../src/db/schema/independent/announcements'

class AnnouncementsTestRepository extends AnnouncementsRepository {
  async seedEntry(overwriteEntry?: Partial<AnnouncementsTable>) {
    const values = {
      message: 'someAnnouncement',
      createdAt: new Date('2025-10-10T10:00:00.000Z'),
      ...overwriteEntry,
    }
    const result = await this.db
      .insert(announcementsTable)
      .values(values)
      .execute()

    return { ...values, id: result[0].insertId }
  }

  async deleteAll() {
    // eslint-disable-next-line drizzle/enforce-delete-with-where
    await this.db.delete(announcementsTable).execute()
  }
}

export default AnnouncementsTestRepository

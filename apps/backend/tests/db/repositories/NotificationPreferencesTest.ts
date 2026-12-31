import NotificationPreferencesRepository from '../../../src/db/repository/NotificationPreferences'
import notificationMutesTable from '../../../src/db/schema/notificationMutes'
import { eq } from 'drizzle-orm'

class NotificationPreferencesTestRepository extends NotificationPreferencesRepository {
  async findMutedAreaRows(userId: number) {
    return await this.db
      .select()
      .from(notificationMutesTable)
      .where(eq(notificationMutesTable.userId, userId))
      .execute()
  }
}

export default NotificationPreferencesTestRepository

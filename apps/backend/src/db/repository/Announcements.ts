import type { MySql2Database } from 'drizzle-orm/mysql2'
import { desc, eq, gte } from 'drizzle-orm'
import announcementsTable, {
  AnnouncementsTable,
  AnnouncementsTableNew,
} from '../schema/independent/announcements'

class AnnouncementsRepository {
  constructor(protected db: MySql2Database) {
    this.db = db
  }

  async findNewest(
    since: Date | null,
    limit: number,
  ): Promise<AnnouncementsTable[]> {
    const query = this.db.select().from(announcementsTable)

    return await (
      since ? query.where(gte(announcementsTable.createdAt, since)) : query
    )
      .orderBy(desc(announcementsTable.createdAt), desc(announcementsTable.id))
      .limit(limit)
      .execute()
  }

  async create(entry: AnnouncementsTableNew): Promise<{ id: number }> {
    const result = await this.db
      .insert(announcementsTable)
      .values(entry)
      .$returningId()
    return result[0]
  }

  async remove(id: number): Promise<boolean> {
    const result = await this.db
      .delete(announcementsTable)
      .where(eq(announcementsTable.id, id))
      .execute()
    return result[0].affectedRows > 0
  }
}

export default AnnouncementsRepository

import HomeLayoutsRepository from '../../../src/db/repository/HomeLayouts'
import homeLayoutsTable from '../../../src/db/schema/homeLayouts'
import type { HomeLayoutsTableNew } from '../../../src/db/schema/homeLayouts'
import { eq } from 'drizzle-orm'

class HomeLayoutsTestRepository extends HomeLayoutsRepository {
  async findRows(userId: number) {
    return await this.db
      .select()
      .from(homeLayoutsTable)
      .where(eq(homeLayoutsTable.userId, userId))
      .execute()
  }

  async insertRow(row: HomeLayoutsTableNew) {
    await this.db.insert(homeLayoutsTable).values(row).execute()
  }
}

export default HomeLayoutsTestRepository

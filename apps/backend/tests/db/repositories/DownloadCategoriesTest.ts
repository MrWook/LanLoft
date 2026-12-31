import DownloadCategoriesRepository from '../../../src/db/repository/DownloadCategories'
import downloadCategoriesTable, {
  type DownloadCategoriesTableNew,
} from '../../../src/db/schema/independent/downloadCategories'

class DownloadCategoriesTestRepository extends DownloadCategoriesRepository {
  async seedEntry(overwriteEntry?: Partial<DownloadCategoriesTableNew>) {
    const values = {
      name: 'Category',
      position: 0,
      ...overwriteEntry,
    }
    const result = await this.db
      .insert(downloadCategoriesTable)
      .values(values)
      .execute()

    return { ...values, id: result[0].insertId }
  }

  async deleteAll() {
    // eslint-disable-next-line drizzle/enforce-delete-with-where
    await this.db.delete(downloadCategoriesTable).execute()
  }
}

export default DownloadCategoriesTestRepository

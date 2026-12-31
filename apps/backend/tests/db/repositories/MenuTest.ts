import MenuRepository from '../../../src/db/repository/Menu'
import menuTable, { MenuTable } from '../../../src/db/schema/independent/menu'
import { eq } from 'drizzle-orm'

class MenuTestRepository extends MenuRepository {
  async seedEntry(overwriteEntry?: Partial<MenuTable>) {
    const values = {
      titleKey: 'someMenuEntry',
      isActive: true,
      ...overwriteEntry,
    }
    const result = await this.db.insert(menuTable).values(values).execute()

    return { ...values, id: result[0].insertId }
  }

  async deleteEntry(id: number) {
    await this.db.delete(menuTable).where(eq(menuTable.id, id)).execute()
  }

  async deleteAll() {
    // eslint-disable-next-line drizzle/enforce-delete-with-where
    await this.db.delete(menuTable).execute()
  }
}

export default MenuTestRepository

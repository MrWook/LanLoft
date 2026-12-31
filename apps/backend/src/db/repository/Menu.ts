import type { MySql2Database } from 'drizzle-orm/mysql2'
import { eq } from 'drizzle-orm'
import menuTable, { MenuTable } from '../schema/independent/menu'

class MenuRepository {
  constructor(private db: MySql2Database) {
    this.db = db
  }

  async findAll(): Promise<MenuTable[]> {
    const result = await this.db.select().from(menuTable).execute()
    return result
  }

  async activateEntry(id: number) {
    await this.db
      .update(menuTable)
      .set({ status: true })
      .where(eq(menuTable.id, id))
  }

  async deactivateEntry(id: number) {
    await this.db
      .update(menuTable)
      .set({ status: false })
      .where(eq(menuTable.id, id))
  }
}

export default MenuRepository

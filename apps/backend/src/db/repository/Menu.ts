import type { MySql2Database } from 'drizzle-orm/mysql2'
import menuTable, { MenuTable } from '../schema/independent/menu'

class MenuRepository {
  constructor(private db: MySql2Database) {
    this.db = db
  }

  async findAll(): Promise<MenuTable[]> {
    const result = await this.db.select().from(menuTable).execute()
    return result
  }
}

export default MenuRepository

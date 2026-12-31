import type { MySql2Database } from 'drizzle-orm/mysql2'
import permissionGroupsTable from '../schema/permissionGroups'

class PermissionGroupsRepository {
  constructor(private db: MySql2Database) {
    this.db = db
  }

  async findAll() {
    const result = await this.db.select().from(permissionGroupsTable).execute()
    return result.length ? result : null
  }
}

export default PermissionGroupsRepository

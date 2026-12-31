import type { MySql2Database } from 'drizzle-orm/mysql2'
import permissionGroupsTable, {
  PermissionGroupsTable,
} from '../schema/permissionGroups'

class PermissionGroupsRepository {
  constructor(protected db: MySql2Database) {
    this.db = db
  }

  async findAll(): Promise<PermissionGroupsTable[]> {
    const result = await this.db.select().from(permissionGroupsTable).execute()
    return result
  }
}

export default PermissionGroupsRepository

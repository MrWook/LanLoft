import type { MySql2Database } from 'drizzle-orm/mysql2'
import permissionGroupsTable, {
  PermissionGroupsTable,
} from '@repo/db/src/schema/permissionGroups'

class PermissionGroupsRepository {
  constructor(private db: MySql2Database) {
    this.db = db
  }

  async findAll(): Promise<PermissionGroupsTable[]> {
    const result = await this.db.select().from(permissionGroupsTable).execute()
    return result
  }
}

export default PermissionGroupsRepository

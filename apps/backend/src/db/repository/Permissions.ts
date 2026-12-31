import type { MySql2Database } from 'drizzle-orm/mysql2'
import { and, eq } from 'drizzle-orm'
import permissionsTable from '@repo/shared/src/db/schema/permissions'

class PermissionsRepository {
  constructor(private db: MySql2Database) {
    this.db = db
  }

  async findByGroupId(groupId: number) {
    const result = await this.db
      .select()
      .from(permissionsTable)
      .where(eq(permissionsTable.permissionGroupId, groupId))
      .execute()
    return result.length ? result : null
  }

  async findRoutePermission(groupId: number, routeName: string) {
    const result = await this.db
      .select()
      .from(permissionsTable)
      .where(
        and(
          eq(permissionsTable.permissionGroupId, groupId),
          eq(permissionsTable.routeName, routeName),
        ),
      )
      .execute()
    return result.length ? result[0] : null
  }
}

export default PermissionsRepository

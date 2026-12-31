import type { MySql2Database } from 'drizzle-orm/mysql2'
import { and, eq, inArray, or } from 'drizzle-orm'
import { ATTENDEE_PERMISSION_GROUP_NAME } from '@repo/shared/src/api/admin/permissionGroups/permissionGroupFields.schema'
import permissionsTable from '../schema/permissions'
import permissionGroupsTable from '../schema/permissionGroups'

class PermissionsRepository {
  constructor(protected db: MySql2Database) {
    this.db = db
  }

  // the group's own rows only, the ones an admin edits
  async findByGroupId(groupId: number) {
    const result = await this.db
      .select()
      .from(permissionsTable)
      .where(eq(permissionsTable.permissionGroupId, groupId))
      .execute()
    return result.length ? result : null
  }

  // Every group also holds what the attendee group holds, so a staff member keeps the attendee permissions without
  // a copy of them in each group.
  private heldBy(groupId: number) {
    return or(
      eq(permissionsTable.permissionGroupId, groupId),
      inArray(
        permissionsTable.permissionGroupId,
        this.db
          .select({ id: permissionGroupsTable.id })
          .from(permissionGroupsTable)
          .where(
            eq(permissionGroupsTable.name, ATTENDEE_PERMISSION_GROUP_NAME),
          ),
      ),
    )
  }

  async findHeldRouteNames(groupId: number): Promise<string[]> {
    const result = await this.db
      .selectDistinct({ routeName: permissionsTable.routeName })
      .from(permissionsTable)
      .where(this.heldBy(groupId))
      .orderBy(permissionsTable.routeName)
      .execute()
    return result.map((row) => row.routeName)
  }

  async findRoutePermission(groupId: number, routeName: string) {
    const result = await this.db
      .select()
      .from(permissionsTable)
      .where(
        and(this.heldBy(groupId), eq(permissionsTable.routeName, routeName)),
      )
      .limit(1)
      .execute()
    return result.length ? result[0] : null
  }
}

export default PermissionsRepository

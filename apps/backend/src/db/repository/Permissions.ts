import type { MySql2Database } from 'drizzle-orm/mysql2'
import { and, eq, inArray, or } from 'drizzle-orm'
import { ATTENDEE_PERMISSION_GROUP_NAME } from '@repo/shared/src/api/admin/permissionGroups/permissionGroupFields.schema'
import permissionsTable from '../schema/permissions'
import permissionGroupsTable from '../schema/permissionGroups'
import usersTable from '../schema/users'
import { UserStatus } from '@repo/shared/src/api/typeList.schema'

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

  // The users among the given ones who hold the permission, a super user always. The groups are few, so each one is
  // asked once instead of joining the users to the permissions.
  async findHolderIds(
    userIds: readonly number[],
    routeName: string,
  ): Promise<number[]> {
    if (!userIds.length) {
      return []
    }

    const users = await this.db
      .select({
        id: usersTable.id,
        isSuper: usersTable.isSuper,
        permissionGroupId: usersTable.permissionGroupId,
      })
      .from(usersTable)
      .where(inArray(usersTable.id, [...userIds]))
      .execute()
    const groupIds = [...new Set(users.map((user) => user.permissionGroupId))]
    const holdingGroupIds = new Set<number>()
    for (const groupId of groupIds) {
      const permission = await this.findRoutePermission(groupId, routeName)
      if (permission) {
        holdingGroupIds.add(groupId)
      }
    }
    return users
      .filter(
        (user) => user.isSuper || holdingGroupIds.has(user.permissionGroupId),
      )
      .map((user) => user.id)
  }

  // The active users who hold the permission, with the same rules as findHolderIds
  async findActiveHolderIds(routeName: string): Promise<number[]> {
    const active = await this.db
      .select({ id: usersTable.id })
      .from(usersTable)
      .where(eq(usersTable.status, UserStatus.ACTIVE))
      .execute()
    return await this.findHolderIds(
      active.map((user) => user.id),
      routeName,
    )
  }
}

export default PermissionsRepository

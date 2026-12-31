import type { MySql2Database } from 'drizzle-orm/mysql2'
import { and, asc, count, eq, inArray } from 'drizzle-orm'
import permissionGroupsTable, {
  PermissionGroupsTable,
  PermissionGroupsTableNew,
} from '../schema/permissionGroups'
import permissionsTable from '../schema/permissions'
import usersTable from '../schema/users'

export interface PermissionGroupWithPermissions extends PermissionGroupsTable {
  routeNames: string[]
  userCount: number
}

class PermissionGroupsRepository {
  constructor(protected db: MySql2Database) {
    this.db = db
  }

  async findAll(): Promise<PermissionGroupsTable[]> {
    const result = await this.db.select().from(permissionGroupsTable).execute()
    return result
  }

  async findAllWithPermissions(): Promise<PermissionGroupWithPermissions[]> {
    const groups = await this.db
      .select()
      .from(permissionGroupsTable)
      .orderBy(asc(permissionGroupsTable.id))
      .execute()
    const permissions = await this.db
      .select()
      .from(permissionsTable)
      .orderBy(asc(permissionsTable.routeName))
      .execute()
    const userCounts = await this.db
      .select({
        permissionGroupId: usersTable.permissionGroupId,
        userCount: count(),
      })
      .from(usersTable)
      .groupBy(usersTable.permissionGroupId)
      .execute()

    return groups.map((group) => ({
      ...group,
      routeNames: permissions
        .filter((permission) => permission.permissionGroupId === group.id)
        .map((permission) => permission.routeName),
      userCount:
        userCounts.find((entry) => entry.permissionGroupId === group.id)
          ?.userCount ?? 0,
    }))
  }

  async findById(id: number): Promise<PermissionGroupsTable | null> {
    const result = await this.db
      .select()
      .from(permissionGroupsTable)
      .where(eq(permissionGroupsTable.id, id))
      .execute()
    return result.length ? result[0] : null
  }

  async findByName(name: string): Promise<PermissionGroupsTable | null> {
    const result = await this.db
      .select()
      .from(permissionGroupsTable)
      .where(eq(permissionGroupsTable.name, name))
      .execute()
    return result.length ? result[0] : null
  }

  async countUsers(id: number): Promise<number> {
    const [{ userCount }] = await this.db
      .select({ userCount: count() })
      .from(usersTable)
      .where(eq(usersTable.permissionGroupId, id))
      .execute()
    return userCount
  }

  async create(
    data: PermissionGroupsTableNew,
    routeNames: string[],
  ): Promise<{ id: number }> {
    return await this.db.transaction(async (transaction) => {
      const [{ id }] = await transaction
        .insert(permissionGroupsTable)
        .values(data)
        .$returningId()
      if (routeNames.length) {
        await transaction
          .insert(permissionsTable)
          .values(
            routeNames.map((routeName) => ({
              routeName,
              permissionGroupId: id,
            })),
          )
          .execute()
      }
      return { id }
    })
  }

  // Out of the grantableRouteNames the group holds exactly the routeNames afterwards, which must be among them. Its
  // permissions of other names, such as the ones seeded for routes that don't exist yet, stay as they are. False when
  // the group is gone, e.g. deleted after the route read it; the update locks its row, so it can't go in between.
  async update(
    id: number,
    data: PermissionGroupsTableNew,
    routeNames: string[],
    grantableRouteNames: string[],
  ): Promise<boolean> {
    return await this.db.transaction(async (transaction) => {
      // mysql2 sets FOUND_ROWS, so a group that keeps its name counts as well
      const result = await transaction
        .update(permissionGroupsTable)
        .set(data)
        .where(eq(permissionGroupsTable.id, id))
        .execute()
      if (result[0].affectedRows === 0) {
        return false
      }
      if (grantableRouteNames.length) {
        await transaction
          .delete(permissionsTable)
          .where(
            and(
              eq(permissionsTable.permissionGroupId, id),
              inArray(permissionsTable.routeName, grantableRouteNames),
            ),
          )
          .execute()
      }
      if (routeNames.length) {
        await transaction
          .insert(permissionsTable)
          .values(
            routeNames.map((routeName) => ({
              routeName,
              permissionGroupId: id,
            })),
          )
          .execute()
      }
      return true
    })
  }

  // The permissions of the group go with it, a group that still has users can't be removed (users.permissionGroupId)
  async remove(id: number): Promise<boolean> {
    const result = await this.db
      .delete(permissionGroupsTable)
      .where(eq(permissionGroupsTable.id, id))
      .execute()
    return result[0].affectedRows > 0
  }
}

export default PermissionGroupsRepository

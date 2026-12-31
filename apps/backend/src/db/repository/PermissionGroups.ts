import type { MySql2Database } from 'drizzle-orm/mysql2'
import { and, asc, count, eq, inArray } from 'drizzle-orm'
import permissionGroupsTable, {
  PermissionGroupsTable,
  PermissionGroupsTableNew,
} from '../schema/permissionGroups'
import permissionsTable from '../schema/permissions'
import usersTable from '../schema/users'
import PermissionGroupChangedError from '../../services/permissionGroups/PermissionGroupChangedError'

export interface PermissionGroupWithPermissions extends PermissionGroupsTable {
  routeNames: string[]
  userCount: number
}

// The order of the list is not part of what was loaded
const isSameNames = (stored: string[], loaded: string[]) => {
  const loadedNames = new Set(loaded)
  return (
    new Set(stored).size === loadedNames.size &&
    stored.every((name) => loadedNames.has(name))
  )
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
  // the group is gone, e.g. deleted after the route read it. A group whose name or own permissions differ from the
  // loaded ones is refused with a PermissionGroupChangedError, as the replacement would undo that change; the row lock
  // keeps another edit from coming in between.
  async update(
    id: number,
    data: PermissionGroupsTableNew,
    routeNames: string[],
    grantableRouteNames: string[],
    loaded: { name: string; routeNames: string[] },
  ): Promise<boolean> {
    return await this.db.transaction(async (transaction) => {
      const storedRows = await transaction
        .select({ name: permissionGroupsTable.name })
        .from(permissionGroupsTable)
        .where(eq(permissionGroupsTable.id, id))
        .for('update')
        .execute()
      const stored = storedRows.at(0)
      if (!stored) {
        return false
      }
      const held = await transaction
        .select({ routeName: permissionsTable.routeName })
        .from(permissionsTable)
        .where(eq(permissionsTable.permissionGroupId, id))
        .execute()
      if (
        stored.name !== loaded.name ||
        !isSameNames(
          held.map((permission) => permission.routeName),
          loaded.routeNames,
        )
      ) {
        throw new PermissionGroupChangedError()
      }

      await transaction
        .update(permissionGroupsTable)
        .set(data)
        .where(eq(permissionGroupsTable.id, id))
        .execute()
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

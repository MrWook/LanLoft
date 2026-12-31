import { MySql2Database } from 'drizzle-orm/mysql2'
import { inArray } from 'drizzle-orm'
import permissionGroupsTable from '../schema/permissionGroups'
import permissionsTable from '../schema/permissions'
import { predefinedGrants } from './predefinedPermissionGroups'

export default async function seedPredefinedPermissions(db: MySql2Database) {
  const grants = predefinedGrants()
  const groupNames = [...new Set(grants.map((grant) => grant.groupName))]
  const groups = await db
    .select({ id: permissionGroupsTable.id, name: permissionGroupsTable.name })
    .from(permissionGroupsTable)
    .where(inArray(permissionGroupsTable.name, groupNames))
  const groupIds = new Map(groups.map((group) => [group.name, group.id]))

  const rows = grants.map((grant) => {
    const permissionGroupId = groupIds.get(grant.groupName)
    if (permissionGroupId === undefined) {
      throw new Error(`The predefined group ${grant.groupName} is missing`)
    }
    return { routeName: grant.routeName, permissionGroupId }
  })

  // ignore, as the rows of other features that the seed gave the admin group with a fixed id (the audit log) exist
  await db.insert(permissionsTable).ignore().values(rows)
}

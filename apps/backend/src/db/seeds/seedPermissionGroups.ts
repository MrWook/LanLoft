import { MySql2Database } from 'drizzle-orm/mysql2'
import { PREDEFINED_PERMISSION_GROUP_NAMES } from '@repo/shared/src/api/admin/permissionGroups/permissionGroupFields.schema'
import permissionGroupsTable from '../schema/permissionGroups'

// One insert in order, so admin and user keep the ids 1 and 2 that the seeded rows refer to
export default async function seedPermissionGroups(db: MySql2Database) {
  await db
    .insert(permissionGroupsTable)
    .values(PREDEFINED_PERMISSION_GROUP_NAMES.map((name) => ({ name })))
    .execute()
}

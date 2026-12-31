import { MySql2Database } from 'drizzle-orm/mysql2'
import permissionGroupsTable from '@repo/shared/src/db/schema/permissionGroups'

export default async function seedPermissionGroups(db: MySql2Database) {
  await db
    .insert(permissionGroupsTable)
    .values([
      {
        name: 'admin',
      },
      {
        name: 'user',
      },
    ])
    .execute()
}

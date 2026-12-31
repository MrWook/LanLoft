import { MySql2Database } from 'drizzle-orm/mysql2'
import permissionsTable from '@repo/shared/src/db/schema/permissions'

export default async function seedPermissions(db: MySql2Database) {
  await db
    .insert(permissionsTable)
    .values([
      {
        routeName: 'gameSearchCreate',
        permissionGroupId: 2,
      },
      {
        routeName: 'gameSearchJoin',
        permissionGroupId: 2,
      },
      {
        routeName: 'gameSearchUpdateStatus',
        permissionGroupId: 2,
      },
      {
        routeName: 'profileUpdate',
        permissionGroupId: 2,
      },
      {
        routeName: 'seatingCheckIn',
        permissionGroupId: 2,
      },
      {
        routeName: 'tournamentJoin',
        permissionGroupId: 2,
      },
      {
        routeName: 'tournamentUpdateWinner',
        permissionGroupId: 2,
      },
      {
        routeName: 'ordersList',
        permissionGroupId: 2,
      },
      {
        routeName: 'ordersCreate',
        permissionGroupId: 2,
      },
      {
        routeName: 'ordersUpdate',
        permissionGroupId: 2,
      },
      {
        routeName: 'ordersDelete',
        permissionGroupId: 2,
      },
    ])
    .execute()
}

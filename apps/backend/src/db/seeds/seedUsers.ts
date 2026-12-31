import { MySql2Database } from 'drizzle-orm/mysql2'
import usersTable from '@repo/shared/src/db/schema/users'
import { UserStatus } from '@repo/shared/src/api/typeList.schema'

export default async function seedMarkupContent(db: MySql2Database) {
  await db
    .insert(usersTable)
    .values([
      {
        username: 'admin',
        // todo this need to be random and printed on setup
        password:
          '***REMOVED***',
        status: UserStatus.ACTIVE,
        isSuper: true,
        permissionGroupId: 1,
      },
    ])
    .execute()
}

import { MySql2Database } from 'drizzle-orm/mysql2'
import usersTable, { UserStatus } from '../schema/users'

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
        createdAt: new Date(),
      },
    ])
    .execute()
}

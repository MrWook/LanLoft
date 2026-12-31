import { MySql2Database } from 'drizzle-orm/mysql2'
import bcrypt from 'bcrypt'
import { randomBytes } from 'node:crypto'
import usersTable from '../schema/users'
import { UserStatus } from '@repo/shared/src/api/typeList.schema'

const BCRYPT_COST = 12

// Every installation gets its own admin password, so a password known from another one (or from the repository)
// doesn't open it: the one the operator set (APP_ADMIN_INITIAL_PASSWORD), else a random one. Returns only a random
// password, for the caller to print once, as the database keeps just its hash.
export default async function seedUsers(
  db: MySql2Database,
  initialPassword: string | undefined,
) {
  // docker-compose.yml passes an unset APP_ADMIN_INITIAL_PASSWORD as an empty string
  const isInitialPasswordSet =
    initialPassword !== undefined && initialPassword !== ''
  const adminPassword = isInitialPasswordSet
    ? initialPassword
    : randomBytes(12).toString('base64url')
  const password = await bcrypt.hash(adminPassword, BCRYPT_COST)
  await db
    .insert(usersTable)
    .values([
      {
        username: 'admin',
        password,
        status: UserStatus.ACTIVE,
        isSuper: true,
        permissionGroupId: 1,
        // whoever read the password from the log or the compose file knows it too
        mustChangePassword: true,
      },
    ])
    .execute()
  return isInitialPasswordSet ? undefined : adminPassword
}

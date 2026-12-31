import { MySql2Database } from 'drizzle-orm/mysql2'
import bcrypt from 'bcrypt'
import { randomBytes } from 'node:crypto'
import usersTable from '../schema/users'
import { UserStatus } from '@repo/shared/src/api/typeList.schema'

const BCRYPT_COST = 12

// Every installation gets its own admin password, so a password known from another one (or from the repository)
// doesn't open it. Returns the password for the caller to print once, as only its hash is stored.
export default async function seedUsers(db: MySql2Database) {
  const adminPassword = randomBytes(12).toString('base64url')
  await db
    .insert(usersTable)
    .values([
      {
        username: 'admin',
        password: await bcrypt.hash(adminPassword, BCRYPT_COST),
        status: UserStatus.ACTIVE,
        isSuper: true,
        permissionGroupId: 1,
      },
    ])
    .execute()
  return adminPassword
}

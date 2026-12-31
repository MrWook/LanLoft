import UsersRepository from '../../../src/db/repository/Users'
import usersTable, { UsersTable } from '../../../src/db/schema/users'
import { eq } from 'drizzle-orm'
import { UserStatus } from '@repo/shared/src/api/typeList.schema'
import { randomUUID } from 'node:crypto'

class UsersTestRepository extends UsersRepository {
  async seedEntry(overwriteEntry?: Partial<UsersTable>) {
    const values = {
      username: randomUUID(),
      password: 'somePassword',
      status: UserStatus.ACTIVE,
      isSuper: false,
      permissionGroupId: 1,
      ...overwriteEntry,
    }
    const result = await this.db.insert(usersTable).values(values).execute()

    return { ...values, id: result[0].insertId }
  }

  async deleteEntry(id: number) {
    await this.db.delete(usersTable).where(eq(usersTable.id, id)).execute()
  }
}

export default UsersTestRepository

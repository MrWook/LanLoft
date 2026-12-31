import type { MySql2Database } from 'drizzle-orm/mysql2'
import { eq } from 'drizzle-orm'
import type { UsersTable, UsersTableNew } from '../schema/users'
import usersTable from '../schema/users'

class UsersRepository {
  constructor(protected db: MySql2Database) {
    this.db = db
  }

  async findAll(): Promise<UsersTable[]> {
    return await this.db.select().from(usersTable).execute()
  }

  async findByUsername(username: string) {
    const result = await this.db
      .select()
      .from(usersTable)
      .where(eq(usersTable.username, username))
      .execute()
    return result.length ? result[0] : null
  }

  // What the authentication checks on every request, without the password hash
  async findSession(id: number) {
    const result = await this.db
      .select({
        status: usersTable.status,
        permissionGroupId: usersTable.permissionGroupId,
        isSuper: usersTable.isSuper,
        mustChangePassword: usersTable.mustChangePassword,
        passwordChangedAt: usersTable.passwordChangedAt,
      })
      .from(usersTable)
      .where(eq(usersTable.id, id))
      .execute()
    return result.length ? result[0] : null
  }

  async findById(id: number): Promise<UsersTable | null> {
    const result = await this.db
      .select()
      .from(usersTable)
      .where(eq(usersTable.id, id))
      .execute()
    return result.length ? result[0] : null
  }

  async create(data: UsersTableNew): Promise<UsersTable> {
    const result = await this.db.insert(usersTable).values(data).$returningId()

    // @ts-expect-error
    return {
      ...result[0],
      ...data,
    }
  }

  async update(
    id: number,
    data: Partial<UsersTableNew>,
  ): Promise<UsersTable | null> {
    await this.db
      .update(usersTable)
      .set(data)
      .where(eq(usersTable.id, id))
      .execute()
    return await this.findById(id)
  }

  async remove(id: number): Promise<boolean> {
    const result = await this.db
      .delete(usersTable)
      .where(eq(usersTable.id, id))
      .execute()
    return result[0].affectedRows > 0
  }
}

export default UsersRepository

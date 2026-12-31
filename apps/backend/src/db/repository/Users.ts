import type { MySql2Database } from 'drizzle-orm/mysql2'
import { and, eq, ne, or, sql } from 'drizzle-orm'
import type { ProfileFields } from '@repo/shared/src/api/profile/profile.schema'
import type { UsersTable, UsersTableNew } from '../schema/users'
import usersTable from '../schema/users'

// A blank value is no value
const toNullable = (value: string | null): string | null => {
  const trimmed = value?.trim() ?? ''
  return trimmed.length > 0 ? trimmed : null
}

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

  // A username and a nickname share one namespace, so that no one can pass for another user in the lists. The
  // comparison ignores the case, like the collation of the username index.
  async isNameTaken(
    name: string,
    exceptUserId?: number,
    executor: Pick<MySql2Database, 'select'> = this.db,
  ): Promise<boolean> {
    const lowered = name.toLowerCase()
    const matches = or(
      sql`LOWER(${usersTable.nickname}) = ${lowered}`,
      sql`LOWER(${usersTable.username}) = ${lowered}`,
    )
    const taken = await executor
      .select({ id: usersTable.id })
      .from(usersTable)
      .where(
        exceptUserId === undefined
          ? matches
          : and(ne(usersTable.id, exceptUserId), matches),
      )
      .limit(1)
      .execute()
    return taken.length > 0
  }

  // The nickname must differ from every other nickname and username, whatever the case. A lock on the matching rows
  // would only lock rows that exist, so two claims of a free nickname would both find none and both succeed. Locking
  // every user row first makes the claims of a nickname run one after the other.
  async updateProfile(
    id: number,
    fields: ProfileFields,
  ): Promise<'ok' | 'nicknameTaken'> {
    const values = {
      nickname: toNullable(fields.nickname),
      clanTag: toNullable(fields.clanTag),
      steam: toNullable(fields.steam),
      discord: toNullable(fields.discord),
      battleNet: toNullable(fields.battleNet),
      epic: toNullable(fields.epic),
    }

    return await this.db.transaction(
      async (transaction) => {
        if (values.nickname !== null) {
          await transaction
            .select({ id: usersTable.id })
            .from(usersTable)
            .for('update')
            .execute()
          const taken = await this.isNameTaken(values.nickname, id, transaction)
          if (taken) {
            return 'nicknameTaken'
          }
        }

        await transaction
          .update(usersTable)
          .set(values)
          .where(eq(usersTable.id, id))
          .execute()
        return 'ok'
      },
      { isolationLevel: 'read committed' },
    )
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

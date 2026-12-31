import { describe, expect, it, vi } from 'vitest'
import bcrypt from 'bcrypt'
import type { MySql2Database } from 'drizzle-orm/mysql2'
import { UserStatus } from '@repo/shared/src/api/typeList.schema'
import type { UsersTableNew } from '../schema/users'
import seedUsers from './seedUsers'

// Records the rows instead of writing them, as only what the seed hands to the database matters here
const createDb = () => {
  const values = vi.fn((_rows: UsersTableNew[]) => ({
    execute: vi.fn().mockResolvedValue(undefined),
  }))
  const db = { insert: vi.fn(() => ({ values })) }
  return {
    db: db as unknown as MySql2Database,
    insertedRows: () => values.mock.calls[0][0],
  }
}

describe('seedUsers', () => {
  it('should seed an active super admin who has to change the password', async () => {
    const { db, insertedRows } = createDb()

    await seedUsers(db, 'initial-secret')

    expect(insertedRows()).toEqual([
      {
        username: 'admin',
        password: expect.any(String) as string,
        status: UserStatus.ACTIVE,
        isSuper: true,
        permissionGroupId: 1,
        mustChangePassword: true,
      },
    ])
  })

  it('should store the hash of the initial password and not return it', async () => {
    const { db, insertedRows } = createDb()

    const generatedPassword = await seedUsers(db, 'initial-secret')

    expect(generatedPassword).toBeUndefined()
    expect(
      await bcrypt.compare('initial-secret', insertedRows()[0].password),
    ).toBe(true)
  })

  // docker-compose.yml passes an unset APP_ADMIN_INITIAL_PASSWORD as an empty string
  it.each([undefined, ''])(
    'should generate a password for %j and return it',
    async (initialPassword) => {
      const { db, insertedRows } = createDb()

      const generatedPassword = await seedUsers(db, initialPassword)

      expect(generatedPassword).toMatch(/^[\w-]{16}$/)
      expect(
        await bcrypt.compare(generatedPassword!, insertedRows()[0].password),
      ).toBe(true)
    },
  )
})

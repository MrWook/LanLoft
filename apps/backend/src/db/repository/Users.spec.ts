import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import UsersTestRepository from '~/tests/db/repositories/UsersTest'
import PermissionGroupsTestRepository from '~/tests/db/repositories/PermissionGroupsTest'
import getDrizzleClient, { DrizzleSetup } from '~/tests/setup/getDrizzleClient'
import { UserStatus } from '@repo/shared/src/api/typeList.schema'
import { randomUUID } from 'node:crypto'
import { PermissionGroupsTable } from '~/src/db/schema/permissionGroups'

describe('UsersRepository', () => {
  let drizzleSetup: DrizzleSetup
  let usersRepository: UsersTestRepository
  let permissionGroupsRepository: PermissionGroupsTestRepository
  let permissionGroup: PermissionGroupsTable

  beforeAll(async () => {
    drizzleSetup = await getDrizzleClient()
    usersRepository = new UsersTestRepository(drizzleSetup.db)
    permissionGroupsRepository = new PermissionGroupsTestRepository(
      drizzleSetup.db,
    )
    permissionGroup = await permissionGroupsRepository.seedEntry()
  })

  afterAll(async () => {
    await drizzleSetup.stop()
  })

  it('should find all users', async () => {
    const u1 = await usersRepository.seedEntry({
      permissionGroupId: permissionGroup.id,
    })
    const u2 = await usersRepository.seedEntry({
      permissionGroupId: permissionGroup.id,
    })

    const users = await usersRepository.findAll()
    const foundEntries = users.filter((entry) => {
      return entry.username === u1.username || entry.username === u2.username
    })
    expect(foundEntries).toHaveLength(2)
  })

  it('should find by username', async () => {
    const seeded = await usersRepository.seedEntry({
      permissionGroupId: permissionGroup.id,
    })

    const user = await usersRepository.findByUsername(seeded.username)
    expect(user?.username).toBe(seeded.username)
  })

  it('should return null for an unknown username', async () => {
    const user = await usersRepository.findByUsername(randomUUID())
    expect(user).toBeNull()
  })

  it('should find by id', async () => {
    const seeded = await usersRepository.seedEntry({
      username: 'u1',
      permissionGroupId: permissionGroup.id,
    })

    const user = await usersRepository.findById(seeded.id)
    expect(user?.username).toBe(seeded.username)
  })

  it('should create a user', async () => {
    const data = {
      username: randomUUID(),
      password: randomUUID(),
      status: UserStatus.ACTIVE,
      isSuper: false,
      permissionGroupId: permissionGroup.id,
    }
    const user = await usersRepository.create(data)
    expect(user.username).toBe(data.username)
  })

  it('should update a user', async () => {
    const seeded = await usersRepository.seedEntry({
      username: randomUUID(),
      permissionGroupId: permissionGroup.id,
    })

    const newUsername = randomUUID()
    await usersRepository.update(seeded.id, { username: newUsername })
    const user = await usersRepository.findById(seeded.id)
    expect(user?.username).toBe(newUsername)
  })

  it('should remove a user', async () => {
    const seeded = await usersRepository.seedEntry({
      permissionGroupId: permissionGroup.id,
    })

    const removed = await usersRepository.remove(seeded.id)
    expect(removed).toBe(true)
    const user = await usersRepository.findById(seeded.id)
    expect(user).toBeNull()
  })
})

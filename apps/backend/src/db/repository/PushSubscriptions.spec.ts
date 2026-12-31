import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import PushSubscriptionsTestRepository from '~/tests/db/repositories/PushSubscriptionsTest'
import UsersTestRepository from '~/tests/db/repositories/UsersTest'
import PermissionGroupsTestRepository from '~/tests/db/repositories/PermissionGroupsTest'
import getDrizzleClient, { DrizzleSetup } from '~/tests/setup/getDrizzleClient'

describe('PushSubscriptionsRepository', () => {
  let drizzleSetup: DrizzleSetup
  let repository: PushSubscriptionsTestRepository
  let firstUserId: number
  let secondUserId: number
  const now = new Date('2026-11-20T10:00:00.000Z')
  const sub = (endpoint: string) => ({ endpoint, p256dh: 'key', auth: 'auth' })

  beforeAll(async () => {
    drizzleSetup = await getDrizzleClient()
    repository = new PushSubscriptionsTestRepository(drizzleSetup.db)
    const usersRepository = new UsersTestRepository(drizzleSetup.db)
    const { id: permissionGroupId } = await new PermissionGroupsTestRepository(
      drizzleSetup.db,
    ).seedEntry()
    firstUserId = (await usersRepository.seedEntry({ permissionGroupId })).id
    secondUserId = (await usersRepository.seedEntry({ permissionGroupId })).id
  })

  beforeEach(async () => {
    await repository.deleteAll()
  })

  afterAll(async () => {
    await drizzleSetup.stop()
  })

  it('should upsert by endpoint', async () => {
    await repository.upsert(firstUserId, sub('https://push/a'), now)
    await repository.upsert(firstUserId, sub('https://push/a'), now)
    await repository.upsert(secondUserId, sub('https://push/a'), now)

    const rows = await repository.findAll()

    expect(rows).toHaveLength(1)
    expect(rows[0].userId).toBe(secondUserId)
  })

  it('should find the rows of the given users', async () => {
    await repository.upsert(firstUserId, sub('https://push/a'), now)
    await repository.upsert(secondUserId, sub('https://push/b'), now)

    const rows = await repository.findByUserIds([firstUserId])

    expect(rows.map((row) => row.endpoint)).toEqual(['https://push/a'])
    expect(await repository.findByUserIds([])).toEqual([])
  })

  it('should remove only the own endpoint of the caller', async () => {
    await repository.upsert(firstUserId, sub('https://push/a'), now)

    await repository.removeByEndpoint('https://push/a', secondUserId)
    expect(await repository.findAll()).toHaveLength(1)

    await repository.removeByEndpoint('https://push/a', firstUserId)
    expect(await repository.findAll()).toHaveLength(0)
  })

  it('should remove an endpoint of any user without a user id', async () => {
    await repository.upsert(firstUserId, sub('https://push/a'), now)

    await repository.removeByEndpoint('https://push/a')

    expect(await repository.findAll()).toHaveLength(0)
  })
})

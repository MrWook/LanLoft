import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import PushSubscriptionsTestRepository from '~/tests/db/repositories/PushSubscriptionsTest'
import UsersTestRepository from '~/tests/db/repositories/UsersTest'
import PermissionGroupsTestRepository from '~/tests/db/repositories/PermissionGroupsTest'
import getDrizzleClient, { DrizzleSetup } from '~/tests/setup/getDrizzleClient'

describe('PushSubscriptionsRepository', () => {
  let drizzleSetup: DrizzleSetup
  let repository: PushSubscriptionsTestRepository
  let usersRepository: UsersTestRepository
  let permissionGroupId: number
  let firstUserId: number
  let secondUserId: number
  const now = new Date('2026-11-20T10:00:00.000Z')
  const sub = (endpoint: string) => ({ endpoint, p256dh: 'key', auth: 'auth' })

  beforeAll(async () => {
    drizzleSetup = await getDrizzleClient()
    repository = new PushSubscriptionsTestRepository(drizzleSetup.db)
    usersRepository = new UsersTestRepository(drizzleSetup.db)
    permissionGroupId = (
      await new PermissionGroupsTestRepository(drizzleSetup.db).seedEntry()
    ).id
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

  it('should answer false for a user deleted after the request was authenticated', async () => {
    const deletedUserId = (
      await usersRepository.seedEntry({ permissionGroupId })
    ).id
    await usersRepository.deleteEntry(deletedUserId)
    await repository.upsert(firstUserId, sub('https://push/a'), now)

    const isStored = await repository.upsert(
      deletedUserId,
      sub('https://push/a'),
      now,
    )

    expect(isStored).toBe(false)
    const rows = await repository.findAll()
    expect(rows).toHaveLength(1)
    expect(rows[0].userId).toBe(firstUserId)
  })

  it('should keep the owner of an endpoint that another user sends with other keys', async () => {
    await repository.upsert(firstUserId, sub('https://push/a'), now)
    await repository.upsert(
      secondUserId,
      { endpoint: 'https://push/a', p256dh: 'other', auth: 'other' },
      now,
    )

    const rows = await repository.findAll()

    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({
      userId: firstUserId,
      p256dh: 'key',
      auth: 'auth',
    })
  })

  it('should take the new keys of the own endpoint', async () => {
    await repository.upsert(firstUserId, sub('https://push/a'), now)
    await repository.upsert(
      firstUserId,
      { endpoint: 'https://push/a', p256dh: 'new', auth: 'new' },
      now,
    )

    const rows = await repository.findAll()

    expect(rows[0]).toMatchObject({ p256dh: 'new', auth: 'new' })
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

  it('should delete the subscriptions of a deleted user', async () => {
    const { id: userId } = await usersRepository.seedEntry({
      permissionGroupId,
    })
    await repository.upsert(userId, sub('https://push/a'), now)
    await repository.upsert(firstUserId, sub('https://push/b'), now)

    await usersRepository.deleteEntry(userId)

    expect(await repository.findByUserIds([userId])).toEqual([])
    expect(await repository.findByUserIds([firstUserId])).toHaveLength(1)
  })
})

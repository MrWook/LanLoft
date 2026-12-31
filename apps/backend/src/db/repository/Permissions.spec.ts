import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import PermissionsTestRepository from '~/tests/db/repositories/PermissionsTest'
import PermissionGroupsTestRepository from '~/tests/db/repositories/PermissionGroupsTest'
import getDrizzleClient, { DrizzleSetup } from '~/tests/setup/getDrizzleClient'

describe('PermissionsRepository', () => {
  let drizzleSetup: DrizzleSetup
  let repository: PermissionsTestRepository
  let permissionGroupsRepository: PermissionGroupsTestRepository

  beforeAll(async () => {
    drizzleSetup = await getDrizzleClient()
    repository = new PermissionsTestRepository(drizzleSetup.db)
    permissionGroupsRepository = new PermissionGroupsTestRepository(
      drizzleSetup.db,
    )
  })

  afterAll(async () => {
    await drizzleSetup.stop()
  })

  it('should find permissions by group id', async () => {
    const pg = await permissionGroupsRepository.seedEntry()
    await repository.seedEntry({ permissionGroupId: pg.id })
    await repository.seedEntry({ permissionGroupId: pg.id })

    const permissions = await repository.findByGroupId(pg.id)
    expect(permissions).toHaveLength(2)
  })

  it('should return null for a group without permissions', async () => {
    const pg = await permissionGroupsRepository.seedEntry()

    const permissions = await repository.findByGroupId(pg.id)
    expect(permissions).toBeNull()
  })

  it('should find route permission', async () => {
    const pg = await permissionGroupsRepository.seedEntry()
    const seeded = await repository.seedEntry({
      permissionGroupId: pg.id,
    })

    const permission = await repository.findRoutePermission(
      pg.id,
      seeded.routeName,
    )
    expect(permission).toBeDefined()
    expect(permission?.routeName).toBe(seeded.routeName)
  })

  it('should return null if not found', async () => {
    const permission = await repository.findRoutePermission(1, 'none')
    expect(permission).toBeNull()
  })

  it('should let two groups hold the same permission', async () => {
    const helpers = await permissionGroupsRepository.seedEntry()
    const orga = await permissionGroupsRepository.seedEntry()
    const seeded = await repository.seedEntry({
      permissionGroupId: helpers.id,
    })
    await repository.seedEntry({
      permissionGroupId: orga.id,
      routeName: seeded.routeName,
    })

    expect(
      await repository.findRoutePermission(helpers.id, seeded.routeName),
    ).not.toBeNull()
    expect(
      await repository.findRoutePermission(orga.id, seeded.routeName),
    ).not.toBeNull()
  })

  it('should not let one group hold a permission twice', async () => {
    const pg = await permissionGroupsRepository.seedEntry()
    const seeded = await repository.seedEntry({ permissionGroupId: pg.id })

    await expect(
      repository.seedEntry({
        permissionGroupId: pg.id,
        routeName: seeded.routeName,
      }),
    ).rejects.toThrow()
  })
})

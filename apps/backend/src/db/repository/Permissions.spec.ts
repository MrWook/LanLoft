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
})

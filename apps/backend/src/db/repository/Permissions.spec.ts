import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import PermissionsTestRepository from '~/tests/db/repositories/PermissionsTest'
import PermissionGroupsTestRepository from '~/tests/db/repositories/PermissionGroupsTest'
import permissionGroupsTable from '../schema/permissionGroups'
import { ATTENDEE_PERMISSION_GROUP_NAME } from '@repo/shared/src/api/admin/permissionGroups/permissionGroupFields.schema'
import { eq } from 'drizzle-orm'
import UsersTestRepository from '~/tests/db/repositories/UsersTest'
import { UserStatus } from '@repo/shared/src/api/typeList.schema'
import getDrizzleClient, { DrizzleSetup } from '~/tests/setup/getDrizzleClient'

describe('PermissionsRepository', () => {
  let drizzleSetup: DrizzleSetup
  let repository: PermissionsTestRepository
  let permissionGroupsRepository: PermissionGroupsTestRepository
  let usersRepository: UsersTestRepository

  beforeAll(async () => {
    drizzleSetup = await getDrizzleClient()
    repository = new PermissionsTestRepository(drizzleSetup.db)
    permissionGroupsRepository = new PermissionGroupsTestRepository(
      drizzleSetup.db,
    )
    usersRepository = new UsersTestRepository(drizzleSetup.db)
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

  describe('findActiveHolderIds', () => {
    it('should return the active holders and leave out inactive users and groups without the permission', async () => {
      const holding = await permissionGroupsRepository.seedEntry()
      const other = await permissionGroupsRepository.seedEntry()
      const seeded = await repository.seedEntry({
        permissionGroupId: holding.id,
      })
      const holder = await usersRepository.seedEntry({
        permissionGroupId: holding.id,
      })
      const blocked = await usersRepository.seedEntry({
        permissionGroupId: holding.id,
        status: UserStatus.BLOCKED,
      })
      const outsider = await usersRepository.seedEntry({
        permissionGroupId: other.id,
      })

      const ids = await repository.findActiveHolderIds(seeded.routeName)

      expect(ids).toContain(holder.id)
      expect(ids).not.toContain(blocked.id)
      expect(ids).not.toContain(outsider.id)
    })

    it('should count an active super user without the permission as a holder', async () => {
      const other = await permissionGroupsRepository.seedEntry()
      const superUser = await usersRepository.seedEntry({
        permissionGroupId: other.id,
        isSuper: true,
      })
      const inactiveSuper = await usersRepository.seedEntry({
        permissionGroupId: other.id,
        isSuper: true,
        status: UserStatus.BLOCKED,
      })

      const ids = await repository.findActiveHolderIds(`none-${superUser.id}`)

      expect(ids).toContain(superUser.id)
      expect(ids).not.toContain(inactiveSuper.id)
    })
  })

  describe('the attendee group as the base of every group', () => {
    // the spec database is migrated but not seeded, so the group is created once
    const findOrSeedUserGroup = async () => {
      const existing = await drizzleSetup.db
        .select()
        .from(permissionGroupsTable)
        .where(eq(permissionGroupsTable.name, ATTENDEE_PERMISSION_GROUP_NAME))
      return (
        existing.at(0) ??
        (await permissionGroupsRepository.seedEntry({
          name: ATTENDEE_PERMISSION_GROUP_NAME,
        }))
      )
    }

    it('should find a permission of the attendee group for any group', async () => {
      const user = await findOrSeedUserGroup()
      const staff = await permissionGroupsRepository.seedEntry()
      const seeded = await repository.seedEntry({ permissionGroupId: user.id })

      const permission = await repository.findRoutePermission(
        staff.id,
        seeded.routeName,
      )
      expect(permission?.routeName).toBe(seeded.routeName)
      // the group's own rows stay its own
      expect(await repository.findByGroupId(staff.id)).toBeNull()
    })

    it('should follow the attendee group when it loses a permission', async () => {
      const user = await findOrSeedUserGroup()
      const staff = await permissionGroupsRepository.seedEntry()
      const seeded = await repository.seedEntry({ permissionGroupId: user.id })

      await repository.deleteEntry(user.id, seeded.routeName)

      expect(
        await repository.findRoutePermission(staff.id, seeded.routeName),
      ).toBeNull()
    })

    it('should list the held names once, also when both groups hold one', async () => {
      const user = await findOrSeedUserGroup()
      const staff = await permissionGroupsRepository.seedEntry()
      const shared = await repository.seedEntry({ permissionGroupId: user.id })
      await repository.seedEntry({
        permissionGroupId: staff.id,
        routeName: shared.routeName,
      })
      const own = await repository.seedEntry({
        permissionGroupId: staff.id,
        routeName: `a-${shared.routeName}`,
      })

      const names = await repository.findHeldRouteNames(staff.id)

      expect(names.filter((name) => name === shared.routeName)).toHaveLength(1)
      expect(names).toContain(own.routeName)
      expect(names).toEqual([...names].sort())
    })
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

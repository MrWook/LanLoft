import { describe, expect, it, vi } from 'vitest'
import type { MySql2Database } from 'drizzle-orm/mysql2'
import PermissionsRepository from '../../../db/repository/Permissions'
import effectivePermissions, {
  holdsEffectivePermission,
  type SessionUser,
} from './effectivePermissions'

const db = {} as MySql2Database

const ADMIN_GROUP = 1
const VIEWED_GROUP = 5

// What each group holds, as the repository answers for the group's own permissions plus the user group's
const groupsHold = (
  held: Readonly<Partial<Record<number, readonly string[]>>>,
) => {
  vi.spyOn(PermissionsRepository.prototype, 'findHeldRouteNames')

    .mockImplementation(async (groupId) => [...(held[groupId] ?? [])])
  vi.spyOn(
    PermissionsRepository.prototype,
    'findRoutePermission',
  ).mockImplementation(async (groupId, routeName) =>
    held[groupId]?.includes(routeName)
      ? { id: 1, routeName, permissionGroupId: groupId }
      : null,
  )
}

const viewing = (isViewerSuper = false): SessionUser => ({
  permissionGroupId: ADMIN_GROUP,
  isSuper: false,
  viewAs: {
    permissionGroupId: VIEWED_GROUP,
    name: 'orga',
    isViewerSuper,
  },
})

describe('holdsEffectivePermission', () => {
  it('should refuse a route the group holds and the admin does not', async () => {
    groupsHold({ [ADMIN_GROUP]: ['a'], [VIEWED_GROUP]: ['a', 'b'] })

    await expect(holdsEffectivePermission(db, viewing(), ['b'])).resolves.toBe(
      false,
    )
  })

  it('should allow a write the group and the admin hold', async () => {
    groupsHold({ [ADMIN_GROUP]: ['write'], [VIEWED_GROUP]: ['write'] })

    await expect(
      holdsEffectivePermission(db, viewing(), ['write']),
    ).resolves.toBe(true)
  })

  it('should refuse a write the group lacks', async () => {
    groupsHold({ [ADMIN_GROUP]: ['write'], [VIEWED_GROUP]: [] })

    await expect(
      holdsEffectivePermission(db, viewing(), ['write']),
    ).resolves.toBe(false)
  })

  it('should let a permission that also grants the route pass in both groups', async () => {
    groupsHold({ [ADMIN_GROUP]: ['manage'], [VIEWED_GROUP]: ['host'] })

    await expect(
      holdsEffectivePermission(db, viewing(), ['host', 'manage']),
    ).resolves.toBe(true)
  })

  it('should ask only the viewed group of a super user', async () => {
    groupsHold({ [ADMIN_GROUP]: [], [VIEWED_GROUP]: ['b'] })

    await expect(
      holdsEffectivePermission(db, viewing(true), ['b']),
    ).resolves.toBe(true)
    await expect(
      holdsEffectivePermission(db, viewing(true), ['c']),
    ).resolves.toBe(false)
  })

  it('should let a super user without a view hold everything', async () => {
    groupsHold({})

    await expect(
      holdsEffectivePermission(
        db,
        { permissionGroupId: ADMIN_GROUP, isSuper: true },
        ['anything'],
      ),
    ).resolves.toBe(true)
  })

  it('should ask the own group of a user without a view', async () => {
    groupsHold({ [ADMIN_GROUP]: ['a'] })
    const user = { permissionGroupId: ADMIN_GROUP, isSuper: false }

    await expect(holdsEffectivePermission(db, user, ['a'])).resolves.toBe(true)
    await expect(holdsEffectivePermission(db, user, ['b'])).resolves.toBe(false)
  })
})

describe('effectivePermissions', () => {
  it('should give all to a super user without a view', async () => {
    groupsHold({})

    await expect(
      effectivePermissions(db, { permissionGroupId: 1, isSuper: true }),
    ).resolves.toBe('all')
  })

  it('should give the group of a user without a view', async () => {
    groupsHold({ 3: ['a', 'b'] })

    await expect(
      effectivePermissions(db, { permissionGroupId: 3, isSuper: false }),
    ).resolves.toEqual(new Set(['a', 'b']))
  })

  it('should give the intersection of the group and the admin while viewing', async () => {
    groupsHold({ [ADMIN_GROUP]: ['a', 'b'], [VIEWED_GROUP]: ['b', 'c'] })

    await expect(effectivePermissions(db, viewing())).resolves.toEqual(
      new Set(['b']),
    )
  })

  it('should give exactly the group to a super user viewing', async () => {
    groupsHold({ [ADMIN_GROUP]: [], [VIEWED_GROUP]: ['b', 'c'] })

    await expect(effectivePermissions(db, viewing(true))).resolves.toEqual(
      new Set(['b', 'c']),
    )
  })

  it('should give nothing for a group that holds nothing', async () => {
    groupsHold({ [ADMIN_GROUP]: ['a'], [VIEWED_GROUP]: [] })

    await expect(effectivePermissions(db, viewing())).resolves.toEqual(
      new Set(),
    )
  })
})

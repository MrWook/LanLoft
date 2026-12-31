import { describe, expect, it, vi } from 'vitest'
import type { MySql2Database } from 'drizzle-orm/mysql2'
import PermissionsRepository from '../../../../db/repository/Permissions'
import { ATTENDEE } from '../../../../../tests/tournament/routeHarness'
import canManageFoodRun from './canManageFoodRun'

const db = {} as MySql2Database

describe('canManageFoodRun', () => {
  it('should not allow a visitor', async () => {
    const findMock = vi.spyOn(
      PermissionsRepository.prototype,
      'findRoutePermission',
    )

    await expect(canManageFoodRun(db, null, 1)).resolves.toBe(false)
    expect(findMock).not.toHaveBeenCalled()
  })

  it('should allow the host without asking for the permission', async () => {
    const findMock = vi.spyOn(
      PermissionsRepository.prototype,
      'findRoutePermission',
    )

    await expect(canManageFoodRun(db, ATTENDEE, ATTENDEE.userId)).resolves.toBe(
      true,
    )
    expect(findMock).not.toHaveBeenCalled()
  })

  it('should allow a super user without asking for the permission', async () => {
    const findMock = vi.spyOn(
      PermissionsRepository.prototype,
      'findRoutePermission',
    )

    await expect(
      canManageFoodRun(db, { ...ATTENDEE, isSuper: true }, null),
    ).resolves.toBe(true)
    expect(findMock).not.toHaveBeenCalled()
  })

  it('should allow a user whose group has the permission to manage runs', async () => {
    const findMock = vi
      .spyOn(PermissionsRepository.prototype, 'findRoutePermission')
      .mockResolvedValue({
        id: 9,
        routeName: 'foodRunsManage',
        permissionGroupId: 2,
      })

    await expect(
      canManageFoodRun(db, ATTENDEE, ATTENDEE.userId + 1),
    ).resolves.toBe(true)
    expect(findMock).toHaveBeenCalledWith(2, 'foodRunsManage')
  })

  // A run whose host was deleted has no host id, which must not match anyone
  it('should not allow another attendee, nor anyone as the host of a run without one', async () => {
    vi.spyOn(
      PermissionsRepository.prototype,
      'findRoutePermission',
    ).mockResolvedValue(null)

    await expect(
      canManageFoodRun(db, ATTENDEE, ATTENDEE.userId + 1),
    ).resolves.toBe(false)
    await expect(canManageFoodRun(db, ATTENDEE, null)).resolves.toBe(false)
  })
})

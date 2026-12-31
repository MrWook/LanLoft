import { describe, expect, it, vi } from 'vitest'
import type { MySql2Database } from 'drizzle-orm/mysql2'
import PermissionsRepository from '../../../../db/repository/Permissions'
import { ATTENDEE } from '../../../../../tests/tournament/routeHarness'
import canModerateBoard from './canModerateBoard'

const db = {} as MySql2Database

describe('canModerateBoard', () => {
  it('should not allow a visitor', async () => {
    const findMock = vi.spyOn(
      PermissionsRepository.prototype,
      'findRoutePermission',
    )

    await expect(canModerateBoard(db, null)).resolves.toBe(false)
    expect(findMock).not.toHaveBeenCalled()
  })

  it('should allow a super user without asking for the permission', async () => {
    const findMock = vi.spyOn(
      PermissionsRepository.prototype,
      'findRoutePermission',
    )

    await expect(
      canModerateBoard(db, { ...ATTENDEE, isSuper: true }),
    ).resolves.toBe(true)
    expect(findMock).not.toHaveBeenCalled()
  })

  it('should allow a user whose group has the permission to moderate the board', async () => {
    const findMock = vi
      .spyOn(PermissionsRepository.prototype, 'findRoutePermission')
      .mockResolvedValue({
        id: 9,
        routeName: 'boardModerate',
        permissionGroupId: 2,
      })

    await expect(canModerateBoard(db, ATTENDEE)).resolves.toBe(true)
    expect(findMock).toHaveBeenCalledWith(2, 'boardModerate')
  })

  it('should not allow a user whose group lacks the permission', async () => {
    vi.spyOn(
      PermissionsRepository.prototype,
      'findRoutePermission',
    ).mockResolvedValue(null)

    await expect(canModerateBoard(db, ATTENDEE)).resolves.toBe(false)
  })
})

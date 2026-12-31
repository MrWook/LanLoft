import { describe, expect, it, vi } from 'vitest'
import type { MySql2Database } from 'drizzle-orm/mysql2'
import PermissionsRepository from '../../../../db/repository/Permissions'
import { ATTENDEE } from '../../../../../tests/tournament/routeHarness'
import canHandleTickets from './canHandleTickets'

const db = {} as MySql2Database

describe('canHandleTickets', () => {
  it('should not allow a visitor', async () => {
    const findMock = vi.spyOn(
      PermissionsRepository.prototype,
      'findRoutePermission',
    )

    await expect(canHandleTickets(db, null)).resolves.toBe(false)
    expect(findMock).not.toHaveBeenCalled()
  })

  it('should allow a super user without asking for the permission', async () => {
    const findMock = vi.spyOn(
      PermissionsRepository.prototype,
      'findRoutePermission',
    )

    await expect(
      canHandleTickets(db, { ...ATTENDEE, isSuper: true }),
    ).resolves.toBe(true)
    expect(findMock).not.toHaveBeenCalled()
  })

  it('should allow a user whose group has the permission to handle tickets', async () => {
    const findMock = vi
      .spyOn(PermissionsRepository.prototype, 'findRoutePermission')
      .mockResolvedValue({
        id: 9,
        routeName: 'helpDeskClaim',
        permissionGroupId: 2,
      })

    await expect(canHandleTickets(db, ATTENDEE)).resolves.toBe(true)
    expect(findMock).toHaveBeenCalledWith(2, 'helpDeskClaim')
  })

  it('should not allow a user whose group lacks the permission', async () => {
    vi.spyOn(
      PermissionsRepository.prototype,
      'findRoutePermission',
    ).mockResolvedValue(null)

    await expect(canHandleTickets(db, ATTENDEE)).resolves.toBe(false)
  })
})

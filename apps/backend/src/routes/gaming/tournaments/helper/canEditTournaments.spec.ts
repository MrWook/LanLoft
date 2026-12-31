import { describe, expect, it, vi } from 'vitest'
import type { MySql2Database } from 'drizzle-orm/mysql2'
import PermissionsRepository from '../../../../db/repository/Permissions'
import type { JwtContent } from '../../../../types'
import canEditTournaments from './canEditTournaments'

const db = {} as MySql2Database

const userOf = (overrides: Partial<JwtContent> = {}): JwtContent => ({
  userId: 5,
  username: 'user1',
  permissionGroupId: 2,
  isSuper: false,
  aud: 'aud',
  sub: 'sub',
  iat: 1,
  exp: 2,
  ...overrides,
})

describe('canEditTournaments', () => {
  it('should not allow a visitor', async () => {
    const findMock = vi.spyOn(
      PermissionsRepository.prototype,
      'findRoutePermission',
    )

    await expect(canEditTournaments(db, null)).resolves.toBe(false)
    expect(findMock).not.toHaveBeenCalled()
  })

  it('should allow a super user without asking for the permission', async () => {
    const findMock = vi.spyOn(
      PermissionsRepository.prototype,
      'findRoutePermission',
    )

    await expect(
      canEditTournaments(db, userOf({ isSuper: true })),
    ).resolves.toBe(true)
    expect(findMock).not.toHaveBeenCalled()
  })

  it('should allow a user whose group has the permission to edit tournaments', async () => {
    const findMock = vi
      .spyOn(PermissionsRepository.prototype, 'findRoutePermission')
      .mockResolvedValue({
        id: 9,
        routeName: 'tournamentEdit',
        permissionGroupId: 2,
      })

    await expect(canEditTournaments(db, userOf())).resolves.toBe(true)
    expect(findMock).toHaveBeenCalledWith(2, 'tournamentEdit')
  })

  it('should not allow a user whose group lacks the permission', async () => {
    vi.spyOn(
      PermissionsRepository.prototype,
      'findRoutePermission',
    ).mockResolvedValue(null)

    await expect(canEditTournaments(db, userOf())).resolves.toBe(false)
  })
})

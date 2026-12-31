import { QuietHoursMode } from '@repo/shared/src/api/notificationAreas'
import { describe, expect, it, vi } from 'vitest'
import UsersRepository from '../../../db/repository/Users'
import setupFastify from '../../../../tests/setup/setupFastify'
import listUsersRoute from './list.route'
import { UsersTable } from '../../../db/schema/users'
import { UserStatus } from '@repo/shared/src/api/typeList.schema'
import type { ListUserPayloadSchema } from '@repo/shared/src/api/admin/users/listUser.schema'

describe('GET /admin/users/list', () => {
  const user: UsersTable = {
    id: 1,
    username: 'admin',
    permissionGroupId: 1,
    status: UserStatus.ACTIVE,
    isSuper: false,
    mustChangePassword: false,
    passwordChangedAt: null,
    isSimulated: false,
    quietHoursMode: QuietHoursMode.DEFAULT,
    quietHoursStart: null,
    quietHoursEnd: null,
    doNotDisturbUntil: null,
    nickname: null,
    clanTag: null,
    steam: null,
    discord: null,
    battleNet: null,
    epic: null,
    paidAt: new Date('2026-11-20T10:00:00.000Z'),
    checkedInAt: null,
    password: 'hashedpassword',
  }

  it('should return users successfully', async () => {
    const findAllMock = vi
      .spyOn(UsersRepository.prototype, 'findAll')
      .mockResolvedValue([user])

    const app = await setupFastify()
    app.register(listUsersRoute, { prefix: '/list' })
    const response = await app.inject({
      method: 'GET',
      url: '/list',
    })

    expect(response.statusCode).toBe(200)
    const payload = response.json<ListUserPayloadSchema>()
    expect(payload).toHaveLength(1)
    expect(payload[0].username).toBe('admin')
    expect(findAllMock).toHaveBeenCalledTimes(1)
  })

  it('lists paidAt and checkedInAt as ISO strings', async () => {
    vi.spyOn(UsersRepository.prototype, 'findAll').mockResolvedValue([user])

    const app = await setupFastify()
    app.register(listUsersRoute, { prefix: '/list' })
    const response = await app.inject({ method: 'GET', url: '/list' })

    expect(response.json<ListUserPayloadSchema>()[0]).toMatchObject({
      paidAt: '2026-11-20T10:00:00.000Z',
      checkedInAt: null,
    })
  })
})

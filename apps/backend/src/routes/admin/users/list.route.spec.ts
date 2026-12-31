import { describe, expect, it, vi } from 'vitest'
import UsersRepository from '../../../db/repository/Users'
import setupFastify from '../../../../tests/setup/setupFastify'
import listUsersRoute from './list.route'

describe('GET /admin/users/list', () => {
  it('should return users successfully', async () => {
    const mockUsers = [
      {
        id: 1,
        username: 'admin',
        permissionGroupId: 1,
        status: 'active',
        isSuper: false,
        mustChangePassword: false,
        passwordChangedAt: null,
        nickname: null,
        clanTag: null,
        steam: null,
        discord: null,
        battleNet: null,
        epic: null,
        paidAt: new Date('2026-11-20T10:00:00.000Z'),
        checkedInAt: null,
        password: 'hashedpassword',
      },
    ]

    const findAllMock = vi
      .spyOn(UsersRepository.prototype, 'findAll')
      .mockResolvedValue(mockUsers)

    const app = await setupFastify()
    app.register(listUsersRoute, { prefix: '/list' })
    const response = await app.inject({
      method: 'GET',
      url: '/list',
    })

    console.log(response.payload)
    expect(response.statusCode).toBe(200)
    const payload = response.json()
    console.log(payload)
    expect(payload).toHaveLength(1)
    expect(payload[0].username).toBe('admin')
    expect(findAllMock).toHaveBeenCalledTimes(1)
  })

  it('lists paidAt and checkedInAt as ISO strings', async () => {
    vi.spyOn(UsersRepository.prototype, 'findAll').mockResolvedValue([
      {
        id: 1,
        username: 'admin',
        permissionGroupId: 1,
        status: 'active',
        isSuper: false,
        mustChangePassword: false,
        passwordChangedAt: null,
        nickname: null,
        clanTag: null,
        steam: null,
        discord: null,
        battleNet: null,
        epic: null,
        password: 'hashedpassword',
        paidAt: new Date('2026-11-20T10:00:00.000Z'),
        checkedInAt: null,
      },
    ])

    const app = await setupFastify()
    app.register(listUsersRoute, { prefix: '/list' })
    const response = await app.inject({ method: 'GET', url: '/list' })

    expect(response.json()[0]).toMatchObject({
      paidAt: '2026-11-20T10:00:00.000Z',
      checkedInAt: null,
    })
  })
})

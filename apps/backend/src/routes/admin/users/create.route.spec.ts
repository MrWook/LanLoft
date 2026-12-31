import { describe, expect, it, vi } from 'vitest'
import bcrypt from 'bcrypt'
import { UserStatus } from '@repo/shared/src/api/typeList.schema'
import UsersRepository from '../../../db/repository/Users'
import setupFastify from '../../../../tests/setup/setupFastify'
import createTestConfig from '../../../../tests/setup/createTestConfig'
import createUserRoute from './create.route'

const setupApp = async () => {
  const app = await setupFastify()
  app.decorate('config', createTestConfig())
  app.register(createUserRoute, { prefix: '/create' })
  return app
}

describe('POST /admin/users/create', () => {
  it('should store a hashed password and never a super user', async () => {
    const createMock = vi
      .spyOn(UsersRepository.prototype, 'create')
      .mockImplementation(async (data) => ({
        id: 3,
        username: data.username,
        password: data.password,
        status: data.status ?? null,
        isSuper: data.isSuper,
        permissionGroupId: data.permissionGroupId,
      }))
    const app = await setupApp()

    const response = await app.inject({
      method: 'POST',
      url: '/create',
      payload: {
        username: 'newUser',
        password: 'secret',
        status: UserStatus.ACTIVE,
        permissionGroupId: 2,
        isSuper: true,
      },
    })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toMatchObject({
      id: 3,
      username: 'newUser',
      status: UserStatus.ACTIVE,
      isSuper: false,
      permissionGroupId: 2,
    })
    const storedUser = createMock.mock.calls[0][0]
    expect(storedUser).toMatchObject({
      username: 'newUser',
      status: UserStatus.ACTIVE,
      permissionGroupId: 2,
      isSuper: false,
    })
    expect(storedUser.password).not.toBe('secret')
    expect(await bcrypt.compare('secret', storedUser.password)).toBe(true)
  })

  it('should reject a password longer than bcrypt can handle', async () => {
    const createMock = vi.spyOn(UsersRepository.prototype, 'create')
    const app = await setupApp()

    const response = await app.inject({
      method: 'POST',
      url: '/create',
      payload: {
        username: 'newUser',
        password: 'a'.repeat(73),
        status: UserStatus.ACTIVE,
        permissionGroupId: 2,
      },
    })

    expect(response.statusCode).toBe(400)
    expect(createMock).not.toHaveBeenCalled()
  })

  it('should reject an unknown status', async () => {
    const createMock = vi.spyOn(UsersRepository.prototype, 'create')
    const app = await setupApp()

    const response = await app.inject({
      method: 'POST',
      url: '/create',
      payload: {
        username: 'newUser',
        password: 'secret',
        status: 'superadmin',
        permissionGroupId: 2,
      },
    })

    expect(response.statusCode).toBe(400)
    expect(createMock).not.toHaveBeenCalled()
  })
})

import { describe, expect, it, vi } from 'vitest'
import bcrypt from 'bcrypt'
import { UserStatus } from '@repo/shared/src/api/typeList.schema'
import UsersRepository from '../../../db/repository/Users'
import setupFastify from '../../../../tests/setup/setupFastify'
import createTestConfig from '../../../../tests/setup/createTestConfig'
import editUserRoute from './edit.route'

const setupApp = async () => {
  const app = await setupFastify()
  app.decorate('config', createTestConfig())
  app.register(editUserRoute, { prefix: '/edit' })
  return app
}

const existingUser = {
  id: 3,
  username: 'user1',
  password: 'existing-hash',
  status: UserStatus.ACTIVE,
  isSuper: false,
  permissionGroupId: 2,
}

const body = {
  username: 'user1',
  password: '',
  status: UserStatus.ACTIVE,
  permissionGroupId: 2,
}

// A super user's username/password can currently be changed by any admin
// (REVIEW.md #3), so that case is not covered here.
describe('PUT /admin/users/edit/:id', () => {
  it('should hash a new password before storing it', async () => {
    vi.spyOn(UsersRepository.prototype, 'findById').mockResolvedValue(
      existingUser,
    )
    const updateMock = vi
      .spyOn(UsersRepository.prototype, 'update')
      .mockResolvedValue(null)
    const app = await setupApp()

    const response = await app.inject({
      method: 'PUT',
      url: '/edit/3',
      payload: { ...body, username: 'renamed', password: 'new-secret' },
    })

    expect(response.statusCode).toBe(200)
    const [id, storedUser] = updateMock.mock.calls[0]
    expect(id).toBe(3)
    expect(storedUser).toMatchObject({ username: 'renamed' })
    expect(await bcrypt.compare('new-secret', storedUser.password!)).toBe(true)
  })

  it('should keep the existing password when none is sent', async () => {
    vi.spyOn(UsersRepository.prototype, 'findById').mockResolvedValue(
      existingUser,
    )
    const updateMock = vi
      .spyOn(UsersRepository.prototype, 'update')
      .mockResolvedValue(null)
    const app = await setupApp()

    const response = await app.inject({
      method: 'PUT',
      url: '/edit/3',
      payload: { ...body, status: UserStatus.BLOCKED },
    })

    expect(response.statusCode).toBe(200)
    expect(updateMock).toHaveBeenCalledWith(3, {
      ...body,
      status: UserStatus.BLOCKED,
      password: 'existing-hash',
    })
  })

  it('should fail for an unknown user', async () => {
    vi.spyOn(UsersRepository.prototype, 'findById').mockResolvedValue(null)
    const updateMock = vi.spyOn(UsersRepository.prototype, 'update')
    const app = await setupApp()

    const response = await app.inject({
      method: 'PUT',
      url: '/edit/99',
      payload: body,
    })

    expect(response.statusCode).toBe(400)
    expect(response.json().message).toBe('The user could not be found')
    expect(updateMock).not.toHaveBeenCalled()
  })

  it.each([
    ['permission group', { permissionGroupId: 3 }],
    ['status', { status: UserStatus.BLOCKED }],
  ])('should not allow changing the %s of a super user', async (_, change) => {
    vi.spyOn(UsersRepository.prototype, 'findById').mockResolvedValue({
      ...existingUser,
      isSuper: true,
    })
    const updateMock = vi.spyOn(UsersRepository.prototype, 'update')
    const app = await setupApp()

    const response = await app.inject({
      method: 'PUT',
      url: '/edit/3',
      payload: { ...body, ...change },
    })

    expect(response.statusCode).toBe(400)
    expect(response.json().message).toBe(
      'Cannot change specific superuser data',
    )
    expect(updateMock).not.toHaveBeenCalled()
  })

  it('should reject a non-numeric id', async () => {
    const findByIdMock = vi.spyOn(UsersRepository.prototype, 'findById')
    const app = await setupApp()

    const response = await app.inject({
      method: 'PUT',
      url: '/edit/abc',
      payload: body,
    })

    expect(response.statusCode).toBe(400)
    expect(findByIdMock).not.toHaveBeenCalled()
  })
})

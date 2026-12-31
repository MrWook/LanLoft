import { describe, expect, it, vi } from 'vitest'
import { UserStatus } from '@repo/shared/src/api/typeList.schema'
import type { AttendeeEntry } from '@repo/shared/src/api/general/attendees/listAttendees.schema'
import AttendeesRepository from '../../../db/repository/Attendees'
import PermissionsRepository from '../../../db/repository/Permissions'
import UsersRepository from '../../../db/repository/Users'
import setupFastify from '../../../../tests/setup/setupFastify'
import createTestConfig from '../../../../tests/setup/createTestConfig'
import registerJwt from '../../../../tests/setup/registerJwt'
import authenticationPlugin from '../../../fastify/plugins/authenticate/authentication'
import listAttendeesRoute from './list.route'

const setupApp = async () => {
  const app = await setupFastify()
  app.decorate('config', createTestConfig())
  await registerJwt(app)
  await app.register(authenticationPlugin)
  app.register(listAttendeesRoute, { prefix: '/attendees' })
  await app.ready()
  return app
}

const mockSession = () =>
  vi.spyOn(UsersRepository.prototype, 'findSession').mockResolvedValue({
    username: 'user1',
    status: UserStatus.ACTIVE,
    permissionGroupId: 2,
    isSuper: false,
    mustChangePassword: false,
    passwordChangedAt: null,
  })

const cookieOf = (app: Awaited<ReturnType<typeof setupApp>>) => ({
  authorization: app.jwt.sign(
    { userId: 5, username: 'user1', permissionGroupId: 2, isSuper: false },
    { expiresIn: '3d' },
  ),
})

const attendee: AttendeeEntry = {
  id: 1,
  displayName: 'Nick',
  username: 'user1',
  clanTag: 'CLN',
  steam: null,
  discord: 'nick#1',
  battleNet: null,
  epic: null,
  seat: { id: 4, label: 'A1' },
  playing: ['Quake'],
  tournaments: [{ id: 2, name: 'LAN Cup' }],
}

describe('GET /attendees', () => {
  it('should answer the attendees for a group with the permission', async () => {
    vi.spyOn(
      PermissionsRepository.prototype,
      'findRoutePermission',
    ).mockResolvedValue({
      id: 9,
      routeName: 'attendeesList',
      permissionGroupId: 2,
    })
    mockSession()
    vi.spyOn(AttendeesRepository.prototype, 'findAll').mockResolvedValue([
      attendee,
    ])
    const app = await setupApp()

    const response = await app.inject({
      method: 'GET',
      url: '/attendees',
      cookies: cookieOf(app),
    })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ attendees: [attendee] })
  })

  it('should need attendeesList and answer 403 for a group without it', async () => {
    const findPermissionMock = vi
      .spyOn(PermissionsRepository.prototype, 'findRoutePermission')
      .mockResolvedValue(null)
    mockSession()
    const findAllMock = vi.spyOn(AttendeesRepository.prototype, 'findAll')
    const app = await setupApp()

    const response = await app.inject({
      method: 'GET',
      url: '/attendees',
      cookies: cookieOf(app),
    })

    expect(response.statusCode).toBe(403)
    expect(findPermissionMock).toHaveBeenCalledWith(2, 'attendeesList')
    expect(findAllMock).not.toHaveBeenCalled()
  })

  it('should answer 401 without a login', async () => {
    const app = await setupApp()

    const response = await app.inject({ method: 'GET', url: '/attendees' })

    expect(response.statusCode).toBe(401)
  })
})

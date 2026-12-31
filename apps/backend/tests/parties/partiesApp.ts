import type { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import type { FastifyInstance } from 'fastify'
import { vi } from 'vitest'
import { UserStatus } from '@repo/shared/src/api/typeList.schema'
import PermissionsRepository from '../../src/db/repository/Permissions'
import UsersRepository from '../../src/db/repository/Users'
import setupFastify from '../setup/setupFastify'
import createTestConfig from '../setup/createTestConfig'
import registerJwt from '../setup/registerJwt'

const ADMIN_GROUP_ID = 1
const ATTENDEE_GROUP_ID = 2

// A public parties route with the cookies and the JWT of the server, below /parties
export const setupPartiesApp = async (route: FastifyPluginAsyncTypebox) => {
  const app = await setupFastify()
  app.decorate('config', createTestConfig())
  await registerJwt(app)
  app.register(route, { prefix: '/parties' })
  await app.ready()
  return app
}

// The session of an active user, whose group holds the permission (ordersAdminReport by default) when they are an admin
export const sessionCookies = (
  app: FastifyInstance,
  role: 'admin' | 'attendee',
  permission = 'ordersAdminReport',
) => {
  const permissionGroupId =
    role === 'admin' ? ADMIN_GROUP_ID : ATTENDEE_GROUP_ID
  vi.spyOn(UsersRepository.prototype, 'findSession').mockResolvedValue({
    username: 'user1',
    status: UserStatus.ACTIVE,
    permissionGroupId,
    isSuper: false,
    mustChangePassword: false,
    passwordChangedAt: null,
  })
  vi.spyOn(
    PermissionsRepository.prototype,
    'findRoutePermission',
  ).mockImplementation(async (groupId, routeName) =>
    groupId === ADMIN_GROUP_ID && routeName === permission
      ? { id: 1, permissionGroupId: groupId, routeName }
      : null,
  )
  return {
    [app.config.APP_STATIC.jwt.cookieName]: app.jwt.sign(
      { userId: 7, username: role, permissionGroupId, isSuper: false },
      { expiresIn: '1h' },
    ),
  }
}

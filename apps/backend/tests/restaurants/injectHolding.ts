import { vi } from 'vitest'
import type { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import type { InjectOptions } from 'fastify'
import { UserStatus } from '@repo/shared/src/api/typeList.schema'
import PermissionsRepository from '../../src/db/repository/Permissions'
import UsersRepository from '../../src/db/repository/Users'
import authenticationPlugin from '../../src/fastify/plugins/authenticate/authentication'
import createTestConfig from '../setup/createTestConfig'
import registerJwt from '../setup/registerJwt'
import setupFastify from '../setup/setupFastify'

// Sends the request through the authentication hook as an active user whose group holds exactly the named permissions,
// so a spec shows which permission lets a route through and which one doesn't
const injectHolding = async (
  route: FastifyPluginAsyncTypebox,
  options: InjectOptions,
  heldPermissions: string[],
) => {
  vi.spyOn(UsersRepository.prototype, 'findSession').mockResolvedValue({
    status: UserStatus.ACTIVE,
    username: 'user1',
    permissionGroupId: 2,
    isSuper: false,
    mustChangePassword: false,
    passwordChangedAt: null,
  })
  vi.spyOn(
    PermissionsRepository.prototype,
    'findRoutePermission',
  ).mockImplementation(async (permissionGroupId, routeName) =>
    heldPermissions.includes(routeName)
      ? { id: 1, routeName, permissionGroupId }
      : null,
  )

  const app = await setupFastify()
  app.decorate('config', createTestConfig())
  await registerJwt(app)
  await app.register(authenticationPlugin)
  await app.register(route, { prefix: '/restaurants' })
  await app.ready()
  const token = app.jwt.sign({
    userId: 5,
    username: 'user1',
    permissionGroupId: 2,
    isSuper: false,
  })
  return await app.inject({
    ...options,
    headers: { authorization: `Bearer ${token}` },
  })
}

export default injectHolding

import type { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import type { FastifyRequest, InjectOptions, RouteOptions } from 'fastify'
import { UserStatus } from '@repo/shared/src/api/typeList.schema'
import type { UsersTable } from '../../src/db/schema/users'
import setupFastify from '../setup/setupFastify'

type RequestUser = NonNullable<FastifyRequest['user']>

export const ATTENDEE: RequestUser = {
  userId: 5,
  username: 'user1',
  permissionGroupId: 2,
  isSuper: false,
  exp: new Date(),
}

// A user as the users repository finds them
export const storedUser = (
  overrides: Partial<UsersTable> = {},
): UsersTable => ({
  id: 21,
  username: 'alice',
  password: 'hash',
  status: UserStatus.ACTIVE,
  isSuper: false,
  mustChangePassword: false,
  passwordChangedAt: null,
  nickname: null,
  clanTag: null,
  steam: null,
  discord: null,
  battleNet: null,
  epic: null,
  paidAt: null,
  checkedInAt: null,
  permissionGroupId: 2,
  ...overrides,
})

// Registers the route below the prefix (/tournaments unless given) and sends the request. The user stands in for the
// jwtVerify of the authentication hook, which sets request.user, null for a request without a valid token.
export const injectAs = async (
  route: FastifyPluginAsyncTypebox,
  options: InjectOptions,
  user: RequestUser | null = ATTENDEE,
  prefix = '/tournaments',
) => {
  const app = await setupFastify()
  app.addHook('onRequest', async (request) => {
    request.user = user
  })
  app.register(route, { prefix })
  return await app.inject(options)
}

// The method and the config of every route the plugin registers
export const routeConfigsOf = async (route: FastifyPluginAsyncTypebox) => {
  const app = await setupFastify()
  const routes: Pick<RouteOptions, 'method' | 'config'>[] = []
  app.addHook('onRoute', ({ method, config }) => {
    routes.push({ method, config })
  })
  await app.register(route, { prefix: '/tournaments' })
  return routes
}

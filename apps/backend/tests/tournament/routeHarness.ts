import { QuietHoursMode } from '@repo/shared/src/api/notificationAreas'
import type { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import type {
  FastifyInstance,
  FastifyRequest,
  InjectOptions,
  RouteOptions,
} from 'fastify'
import { UserStatus } from '@repo/shared/src/api/typeList.schema'
import type { UsersTable } from '../../src/db/schema/users'
import { readAudit } from '../../src/services/auditLog/auditContext'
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
  paidAt: null,
  checkedInAt: null,
  permissionGroupId: 2,
  ...overrides,
})

// Registers the route below the prefix (/tournaments unless given) and sends the request. The user stands in for the
// jwtVerify of the authentication hook, which sets request.user, null for a request without a valid token.
// prepare may add hooks before the route is registered, e.g. one that captures what the audit log would get.
export const injectAs = async (
  route: FastifyPluginAsyncTypebox,
  options: InjectOptions,
  user: RequestUser | null = ATTENDEE,
  prefix = '/tournaments',
  prepare?: (app: FastifyInstance) => void,
) => {
  const app = await setupFastify()
  app.addHook('onRequest', async (request) => {
    request.user = user
  })
  prepare?.(app)
  app.register(route, { prefix })
  return await app.inject(options)
}

// Collects what each request handed to auditRequest, for the specs of routes that add a detail to the audit log
export const captureAudits = () => {
  const audits: ReturnType<typeof readAudit>[] = []
  return {
    audits,
    prepare: (app: FastifyInstance) => {
      app.addHook('onResponse', async (request) => {
        audits.push(readAudit(request))
      })
    },
  }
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

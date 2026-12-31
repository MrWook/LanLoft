import type { FastifyInstance, FastifyReply } from 'fastify'
import type { LoginPayloadSchema } from '@repo/shared/src/api/authenticate/login.schema'
import type { UsersTable } from '../../../db/schema/users'
import getPermissionsPerRoute from './getPermissionPerRoute'
import buildFlatRoutesConfig from './buildFlatRoutesConfig'
import setSessionCookie from './setSessionCookie'

// Logs the user in with this reply and returns what the frontend keeps of the session: at the login, and at a sign-up
// that needs no approval
const startSession = async (
  fastify: FastifyInstance,
  reply: FastifyReply,
  user: Pick<
    UsersTable,
    | 'id'
    | 'username'
    | 'permissionGroupId'
    | 'isSuper'
    | 'passwordChangedAt'
    | 'mustChangePassword'
  >,
): Promise<LoginPayloadSchema> => {
  const exp = await setSessionCookie(fastify, reply, user)
  const flatRoutesConfig = buildFlatRoutesConfig(fastify.routes)
  const permissions = await getPermissionsPerRoute(
    fastify.db,
    flatRoutesConfig,
    {
      permissionGroupId: user.permissionGroupId,
      isSuper: user.isSuper,
    },
  )

  return {
    permissions,
    exp: exp.toISOString(),
    username: user.username,
    userId: user.id,
    mustChangePassword: user.mustChangePassword,
    isSuper: user.isSuper,
  }
}

export default startSession

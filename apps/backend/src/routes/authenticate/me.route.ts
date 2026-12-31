import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { FastifyRequest } from 'fastify'
import {
  MeStatus,
  mePayloadSchema,
} from '@repo/shared/src/api/authenticate/me.schema'
import buildFlatRoutesConfig from './helper/buildFlatRoutesConfig'
import getPermissionsPerRoute from './helper/getPermissionPerRoute'
import findSessionUser from '../../fastify/plugins/authenticate/findSessionUser'
import { JwtContent } from '../../types'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const buildResponseData = async (
    userData:
      | (JwtContent & NonNullable<Awaited<ReturnType<typeof findSessionUser>>>)
      | null,
    cookies: FastifyRequest['cookies'],
  ) => {
    if (userData) {
      const flatRoutesConfig = buildFlatRoutesConfig(fastify.routes)
      const permissions = await getPermissionsPerRoute(
        fastify.db,
        flatRoutesConfig,
        {
          permissionGroupId: userData.permissionGroupId,
          isSuper: userData.isSuper,
        },
      )
      return {
        status: MeStatus.LOGGED_IN,
        permissions,
        // JWT exp is in seconds since epoch, the schema (like the login route) returns a date-time string
        exp: new Date(userData.exp * 1000).toISOString(),
        username: userData.username,
        userId: userData.userId,
        mustChangePassword: userData.mustChangePassword,
        isSuper: userData.isSuper,
      }
    }
    if (cookies[fastify.config.APP_STATIC.jwt.cookieName]) {
      return {
        status: MeStatus.INVALID,
        permissions: [],
      }
    }
    return {
      status: MeStatus.NOT_LOGGED_IN,
      permissions: [],
    }
  }

  const verifyToken = async (request: FastifyRequest) => {
    try {
      // verifies signature and expiry, a forged or expired token counts as invalid
      const userData = await request.jwtVerify<JwtContent>()
      if (typeof userData.exp !== 'number') {
        return null
      }
      return userData
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
    } catch (unknownError) {
      return null
    }
  }

  const getUserData = async (request: FastifyRequest) => {
    const userData = await verifyToken(request)
    if (!userData) {
      return null
    }
    // the token of a user blocked or deleted since, or from before the last password change, counts as invalid, and
    // the permissions are the ones of the group of now
    const user = await findSessionUser(fastify.db, userData)
    return user ? { ...userData, ...user } : null
  }
  const schema = {
    description: 'Return user data',
    tags: ['authenticate'],
    response: {
      200: mePayloadSchema,
      404: { $ref: 'HttpError' },
    },
  }
  fastify.post(
    '/me',
    { schema, config: { isPermissionNeeded: false, name: 'me' } },
    async (request, reply) => {
      const userData = await getUserData(request)
      const responseData = await buildResponseData(userData, request.cookies)
      await reply.code(200).send(responseData)
    },
  )
}

export default routes

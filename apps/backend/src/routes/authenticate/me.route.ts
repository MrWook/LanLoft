import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import type { FastifyReply, FastifyRequest } from 'fastify'
import {
  MeStatus,
  mePayloadSchema,
} from '@repo/shared/src/api/authenticate/me.schema'
import buildFlatRoutesConfig from './helper/buildFlatRoutesConfig'
import { effectiveRouteNames } from '../../fastify/plugins/authenticate/effectivePermissions'
import setSessionCookie from './helper/setSessionCookie'
import UsersRepository from '../../db/repository/Users'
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
      // while the user views the app as a group, the permissions are those the group and the user both hold
      const permissions = await effectiveRouteNames(
        fastify.db,
        flatRoutesConfig,
        userData,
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
        viewAs: userData.viewAs
          ? {
              permissionGroupId: userData.viewAs.permissionGroupId,
              name: userData.viewAs.name,
            }
          : null,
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
  // The token still claims a view the admin lost the permission for, or of a group that is gone: the request ran with the
  // real permissions, and the new token ends the view for good, so it doesn't come back with the permission.
  const endDroppedView = async (reply: FastifyReply, userId: number) => {
    const user = await new UsersRepository(fastify.db).findById(userId)
    if (user) {
      await setSessionCookie(fastify, reply, user)
    }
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
    {
      schema,
      config: {
        isPermissionNeeded: false,
        name: 'me',
        isViewAsExempt: true,
      },
    },
    async (request, reply) => {
      const userData = await getUserData(request)
      if (
        userData &&
        typeof userData.viewAsGroupId === 'number' &&
        userData.viewAs === null
      ) {
        await endDroppedView(reply, userData.userId)
      }
      const responseData = await buildResponseData(userData, request.cookies)
      await reply.code(200).send(responseData)
    },
  )
}

export default routes

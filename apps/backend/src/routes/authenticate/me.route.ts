import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { FastifyRequest } from 'fastify'
import { mePayloadSchema } from '@repo/shared/src/api/authenticate/me.schema'
import buildFlatRoutesConfig from './helper/buildFlatRoutesConfig'
import getPermissionsPerRoute from './helper/getPermissionPerRoute'
import { JwtContent } from '../../types'

enum MeStatus {
  'NOT_LOGGED_IN' = 'notLoggedIn',
  'LOGGED_IN' = 'loggedIn',
  'INVALID' = 'invalid',
}

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const buildResponseData = async (
    userData: JwtContent | null,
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
        exp: userData.exp.toString(),
        username: userData.username,
        userId: userData.userId,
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

  const getUserData = async (request: FastifyRequest) => {
    try {
      const userData = await request.jwtDecode<JwtContent>()
      if (userData.exp * 1000 < Date.now()) {
        return null
      }
      return userData
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
    } catch (error: unknown) {
      return null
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
    { schema, config: { isPermissionNeeded: false, name: 'me' } },
    async (request, reply) => {
      const userData = await getUserData(request)
      const responseData = await buildResponseData(userData, request.cookies)
      await reply.code(200).send(responseData)
    },
  )
}

export default routes

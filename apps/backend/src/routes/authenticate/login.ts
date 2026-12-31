import type { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { Type } from '@fastify/type-provider-typebox'
import bcrypt from 'bcrypt'
import { addDays } from 'date-fns'
import UsersRepository from '../../db/repository/Users'
import { UserStatus } from '../../db/schema/users'
import FeedbackRepository from '../../db/repository/Feedback'
import PermissionsRepository from '../../db/repository/Permissions'

const schema = {
  description: 'Login',
  body: Type.Object({
    username: Type.String(),
    password: Type.String(),
  }),
  response: {
    200: Type.Object({
      permissions: Type.Array(Type.String()),
      exp: Type.String({ format: 'date-time' }),
      username: Type.String(),
      userId: Type.Number(),
    }),
    404: { $ref: 'HttpError' },
  },
}

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const validateUser = async (username: string, password: string) => {
    const usersRepository = new UsersRepository(fastify.db)
    const user = await usersRepository.findByUsername(username)
    if (!user) {
      throw fastify.customErrors.loginInvalid({ origin: 'login: fetchUser' })
    }

    const compared = await bcrypt.compare(password, user.password)
    if (!compared) {
      throw fastify.customErrors.loginInvalid({
        origin: 'login: compare password',
      })
    }

    // TODO readd again
    // if (user.status !== UserStatus.ACTIVE) {
    //   throw fastify.customErrors.userDisabled({ origin: 'login: status check' })
    // }

    return user
  }

  const buildroutes = () => {
    const routesForPermission = []
    fastify.routes.forEach((fastifyRoutes) => {
      fastifyRoutes.forEach((route) => {
        if (route.config?.name && route.method !== 'HEAD') {
          routesForPermission.push({
            name: route.config.name,
            method: route.method,
            isPermissionNeeded: route.config.isPermissionNeeded,
            url: route.url,
          })
        }
      })
    })
    return routesForPermission
  }

  const getPermissionsPerRoute = async (
    routes: [],
    permissionsGroupId: number,
    isSuper: boolean,
  ) => {
    const permissionsRepository = new PermissionsRepository(fastify.db)
    const permissions =
      await permissionsRepository.findByGroupId(permissionsGroupId)

    if (isSuper) {
    }
  }

  fastify.post(
    '/login',
    { schema, config: { isPermissionNeeded: false, name: 'login' } },
    async (request, reply) => {
      const user = await validateUser(
        request.body.username,
        request.body.password,
      )

      const expiresIn = fastify.config.APP_STATIC.jwt.expiresInDays
      const token = await reply.jwtSign(
        {
          userId: user.id,
          username: user.username,
          permissionGroupId: user.permissionGroupId,
          isSuper: user.isSuper,
        },
        {
          sub: user.username,
          aud: fastify.config.APP_FRONTEND,
          expiresIn: `${expiresIn.toString()}d`,
        },
      )
      // const permissionsrepository = new FeedbackRepository(fastify.db)
      //
      // const permissions = getPermissions()

      await reply
        .setCookie(fastify.config.APP_STATIC.jwt.cookieName, token, {
          // domain: 'your.domain',
          path: '/',
          // secure: true, // send cookie over HTTPS only
          httpOnly: true,
          sameSite: 'lax',
        })
        .code(200)
        .send({
          permissions: [],
          exp: addDays(new Date(), expiresIn),
          username: user.username,
          userId: user.id,
        })
    },
  )
}

export default routes

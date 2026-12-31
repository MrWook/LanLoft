import type { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import bcrypt from 'bcrypt'
import { addDays } from 'date-fns'
import { UserStatus } from '@repo/shared/src/api/typeList.schema'
import {
  loginBodySchema,
  loginPayloadSchema,
} from '@repo/shared/src/api/authenticate/login.schema'
import UsersRepository from '../../db/repository/Users'
import getPermissionsPerRoute from './helper/getPermissionPerRoute'
import buildFlatRoutesConfig from './helper/buildFlatRoutesConfig'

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

    if (user.status !== UserStatus.ACTIVE) {
      throw fastify.customErrors.userDisabled({ origin: 'login: status check' })
    }

    return user
  }

  const schema = {
    description: 'Login',
    tags: ['authenticate'],
    body: loginBodySchema,
    response: {
      200: loginPayloadSchema,
      404: { $ref: 'HttpError' },
    },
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
      const flatRoutesConfig = buildFlatRoutesConfig(fastify.routes)
      const permissions = await getPermissionsPerRoute(
        fastify.db,
        flatRoutesConfig,
        {
          permissionGroupId: user.permissionGroupId,
          isSuper: user.isSuper,
        },
      )

      await reply
        .setCookie(fastify.config.APP_STATIC.jwt.cookieName, token, {
          // domain: 'your.domain',
          path: '/',
          // https only when the frontend is served via https, LAN setups often use plain http
          secure: fastify.config.APP_FRONTEND.startsWith('https://'),
          httpOnly: true,
          sameSite: 'lax',
        })
        .code(200)
        .send({
          permissions,
          exp: addDays(new Date(), expiresIn),
          username: user.username,
          userId: user.id,
        })
    },
  )
}

export default routes

import type { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import bcrypt from 'bcrypt'
import { randomUUID } from 'node:crypto'
import { addDays } from 'date-fns'
import { UserStatus } from '@repo/shared/src/api/typeList.schema'
import {
  loginBodySchema,
  loginPayloadSchema,
} from '@repo/shared/src/api/authenticate/login.schema'
import UsersRepository from '../../db/repository/Users'
import getPermissionsPerRoute from './helper/getPermissionPerRoute'
import buildFlatRoutesConfig from './helper/buildFlatRoutesConfig'
import FailedLogins from './helper/FailedLogins'

const MAX_FAILED_LOGINS = 10
const FAILED_LOGINS_WINDOW_MS = 15 * 60 * 1000

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const failedLogins = new FailedLogins(
    MAX_FAILED_LOGINS,
    FAILED_LOGINS_WINDOW_MS,
  )
  // the password of an unknown user is compared against this, so the response time doesn't tell which usernames exist
  let dummyHash: Promise<string> | undefined
  const getDummyHash = () =>
    (dummyHash ??= bcrypt.hash(
      randomUUID(),
      fastify.config.APP_STATIC.password.bcryptCost,
    ))

  // null for a wrong username or password
  const validateUser = async (username: string, password: string) => {
    const usersRepository = new UsersRepository(fastify.db)
    const user = await usersRepository.findByUsername(username)
    const compared = await bcrypt.compare(
      password,
      user?.password ?? (await getDummyHash()),
    )
    if (!user || !compared) {
      return null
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
      const attemptsKey = `${request.ip} ${request.body.username}`
      if (failedLogins.isLocked(attemptsKey)) {
        throw fastify.customErrors.tooManyRequests({ origin: 'login' })
      }
      const user = await validateUser(
        request.body.username,
        request.body.password,
      )
      if (!user) {
        failedLogins.addFailure(attemptsKey)
        throw fastify.customErrors.loginInvalid({ origin: 'login' })
      }
      failedLogins.reset(attemptsKey)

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

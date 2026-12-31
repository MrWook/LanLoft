import type { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import bcrypt from 'bcrypt'
import { randomUUID } from 'node:crypto'
import { UserStatus } from '@repo/shared/src/api/typeList.schema'
import {
  loginBodySchema,
  loginPayloadSchema,
} from '@repo/shared/src/api/authenticate/login.schema'
import UsersRepository from '../../db/repository/Users'
import getPermissionsPerRoute from './helper/getPermissionPerRoute'
import buildFlatRoutesConfig from './helper/buildFlatRoutesConfig'
import FailedLogins from './helper/FailedLogins'
import setSessionCookie from './helper/setSessionCookie'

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

  // The name about as the collation compares it: without accents, case and trailing spaces
  const normalizeUsername = (username: string) =>
    username.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().trimEnd()

  // A try counts for the user's id, since the database finds a user by every spelling its collation takes for the
  // same name, which would each get tries of their own; and for the normalized name, known or not, so whether a lock
  // answers doesn't tell if a name belongs to someone
  const attemptsKeysOf = (
    ip: string,
    username: string,
    user: { id: number } | null,
  ) => [
    `${ip} name ${normalizeUsername(username)}`,
    ...(user ? [`${ip} user ${user.id.toString()}`] : []),
  ]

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
      const { username, password } = request.body
      const usersRepository = new UsersRepository(fastify.db)
      const user = await usersRepository.findByUsername(username)

      const attemptsKeys = attemptsKeysOf(request.ip, username, user)
      if (attemptsKeys.some((key) => failedLogins.isLocked(key))) {
        throw fastify.customErrors.tooManyRequests({ origin: 'login' })
      }
      // counted before the compare and taken back by a success, so tries sent at once can't all pass the check
      // while bcrypt runs; nothing is awaited between the check and the count
      attemptsKeys.forEach((key) => {
        failedLogins.addFailure(key)
      })

      const compared = await bcrypt.compare(
        password,
        user?.password ?? (await getDummyHash()),
      )
      if (!user || !compared) {
        throw fastify.customErrors.loginInvalid({ origin: 'login' })
      }
      if (user.status !== UserStatus.ACTIVE) {
        throw fastify.customErrors.userDisabled({
          origin: 'login: status check',
        })
      }
      attemptsKeys.forEach((key) => {
        failedLogins.reset(key)
      })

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

      await reply.code(200).send({
        permissions,
        exp: exp.toISOString(),
        username: user.username,
        userId: user.id,
        mustChangePassword: user.mustChangePassword,
      })
    },
  )
}

export default routes

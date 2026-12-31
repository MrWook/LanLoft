import type { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import bcrypt from 'bcrypt'
import { randomUUID } from 'node:crypto'
import { UserStatus } from '@repo/shared/src/api/typeList.schema'
import {
  loginBodySchema,
  loginPayloadSchema,
} from '@repo/shared/src/api/authenticate/login.schema'
import UsersRepository from '../../db/repository/Users'
import FailedLogins from './helper/FailedLogins'
import startSession from './helper/startSession'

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

  // The name about as the collation compares it: without accents, case, the spaces around it and the invisible format
  // characters the collation ignores, so a zero-width space doesn't start a count of its own
  const normalizeUsername = (username: string) =>
    username
      .normalize('NFKD')
      .replace(/[\p{M}\p{Cf}]/gu, '')
      .toLowerCase()
      .trim()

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
      400: { $ref: 'HttpError' },
      404: { $ref: 'HttpError' },
      429: { $ref: 'HttpError' },
    },
  }

  fastify.post(
    '/login',
    {
      schema,
      config: {
        isPermissionNeeded: false,
        name: 'login',
        // every try runs a bcrypt compare, so one client can't keep the CPU busy; generous, since the attendees of a
        // party may all come from the same IP and the failed tries are counted on their own below
        rateLimit: { max: 60, timeWindow: '1 minute' },
      },
    },
    async (request, reply) => {
      const { password } = request.body
      // the names are stored trimmed, and the collation ignores only the trailing spaces
      const username = request.body.username.trim()
      const usersRepository = new UsersRepository(fastify.db)
      const user = await usersRepository.findByUsername(username)

      const attemptsKeys = attemptsKeysOf(request.ip, username, user)
      // A password changed since the first failure lifts the lock, so the one the help desk reset for a guest who
      // locked themselves out works at once
      const passwordChangedAt = user?.passwordChangedAt
      if (passwordChangedAt) {
        attemptsKeys.forEach((key) => {
          failedLogins.resetIfStartedBefore(key, passwordChangedAt.getTime())
        })
      }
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
      // A blocked or deleted account answers like a wrong password, so a guess can't be confirmed on it. A registered
      // one still learns that it waits for its approval.
      if (
        !user ||
        !compared ||
        user.status === UserStatus.BLOCKED ||
        user.status === UserStatus.DELETED
      ) {
        throw fastify.customErrors.loginInvalid({ origin: 'login' })
      }
      // taken back before the status check, so a registered user who tries again and again whether the approval came
      // doesn't lock themselves out
      attemptsKeys.forEach((key) => {
        failedLogins.reset(key)
      })
      if (user.status !== UserStatus.ACTIVE) {
        throw fastify.customErrors.userDisabled({
          origin: 'login: status check',
        })
      }

      await reply.code(200).send(await startSession(fastify, reply, user))
    },
  )
}

export default routes

import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import bcrypt from 'bcrypt'
import {
  changePasswordBodySchema,
  changePasswordPayloadSchema,
} from '@repo/shared/src/api/profile/changePassword.schema'
import UsersRepository from '../../db/repository/Users'
import { EnvironmentKey } from '../../fastify/plugins/env'
import { PASSWORD_CHANGE_ROUTE_NAME } from '../../fastify/plugins/authenticate/authentication'
import requireRequestUser from '../gaming/tournaments/helper/requireRequestUser'
import { passwordChangedNow } from '../../fastify/plugins/authenticate/passwordChangedAt'
import setSessionCookie from '../authenticate/helper/setSessionCookie'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Change the password of the logged in user',
    tags: ['Profile'],
    body: changePasswordBodySchema,
    response: {
      200: changePasswordPayloadSchema,
      400: { $ref: 'HttpError' },
      429: { $ref: 'HttpError' },
    },
  }

  fastify.put(
    '/password',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: PASSWORD_CHANGE_ROUTE_NAME,
        // every try runs bcrypt against the current password, so it doesn't serve to guess it. Counted per user, as
        // the guess is against one account and the attendees may share an IP behind a proxy. The authentication
        // hook runs before the one of the limit, so the user is known here
        rateLimit: {
          max: 5,
          timeWindow: '1 minute',
          keyGenerator: (request) =>
            request.user
              ? `user-${request.user.userId.toString()}`
              : request.ip,
        },
      },
    },
    async (request, reply) => {
      const { userId } = requireRequestUser(
        fastify,
        request,
        PASSWORD_CHANGE_ROUTE_NAME,
      )
      const usersRepository = new UsersRepository(fastify.db)
      const user = await usersRepository.findById(userId)
      if (!user) {
        throw fastify.customErrors.userNotFound({
          origin: PASSWORD_CHANGE_ROUTE_NAME,
        })
      }

      // the session alone doesn't do, as someone could use a computer left logged in at the party
      const isCurrentPassword = await bcrypt.compare(
        request.body.currentPassword,
        user.password,
      )
      if (!isCurrentPassword) {
        throw fastify.customErrors.currentPasswordInvalid({
          origin: PASSWORD_CHANGE_ROUTE_NAME,
        })
      }
      // the flag would go while the password others may know stays
      if (request.body.newPassword === request.body.currentPassword) {
        throw fastify.customErrors.passwordUnchanged({
          origin: PASSWORD_CHANGE_ROUTE_NAME,
        })
      }

      // ends every session from before, e.g. the one on a computer left logged in; this one gets a new token
      const passwordChangedAt = passwordChangedNow(user.passwordChangedAt)
      const password = await bcrypt.hash(
        request.body.newPassword,
        fastify.config[EnvironmentKey.APP_STATIC].password.bcryptCost,
      )
      await usersRepository.update(user.id, {
        password,
        mustChangePassword: false,
        passwordChangedAt,
      })
      // the view goes on, the password change is no reason to end it
      await setSessionCookie(
        fastify,
        reply,
        { ...user, passwordChangedAt },
        request.user?.viewAs?.permissionGroupId,
      )
      // The sockets of the sessions from before would only notice on their next heartbeat; the browsers reconnect with
      // the new token
      fastify.liveUpdates.closeUser(user.id)
    },
  )
}

export default routes

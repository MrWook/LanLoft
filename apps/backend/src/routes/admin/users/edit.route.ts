import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import bcrypt from 'bcrypt'
import {
  editUserParamsSchema,
  editUserBodySchema,
  editUserPayloadSchema,
} from '@repo/shared/src/api/admin/users/editUser.schema'
import UsersRepository from '../../../db/repository/Users'
import isDuplicateEntry from '../../../db/isDuplicateEntry'
import { EnvironmentKey } from '../../../fastify/plugins/env'
import { requireHeldGroup } from '../permission-groups/helper/requireHeldPermissions'
import { passwordChangedNow } from '../../../fastify/plugins/authenticate/passwordChangedAt'
import setSessionCookie from '../../authenticate/helper/setSessionCookie'
import { NotificationKey } from '../../../services/notifications/messages'
import { UserStatus } from '@repo/shared/src/api/typeList.schema'

const USERNAME_INDEX = 'username'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Edit user entry',
    tags: ['Users'],
    params: editUserParamsSchema,
    body: editUserBodySchema,
    response: {
      200: editUserPayloadSchema,
      404: { $ref: 'HttpError' },
    },
  }

  fastify.put(
    '/:id',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'usersEdit',
        // a changed status decides whether the user is listed among the attendees
        liveUpdateTopics: [LiveUpdateTopic.ATTENDEES, LiveUpdateTopic.USERS],
      },
    },
    async (request, reply) => {
      const usersRepository = new UsersRepository(fastify.db)

      const userData = await usersRepository.findById(request.params.id)

      if (!userData) {
        throw fastify.customErrors.userNotFound({
          origin: 'usersEdit',
        })
      }

      if (userData.isSuper) {
        // request.user is set by the jwtVerify of the authentication hook
        if (!request.user?.isSuper) {
          throw fastify.customErrors.superUserChange({
            origin: 'usersEdit',
          })
        }
        const hasChangedPermissionGroup =
          userData.permissionGroupId !== request.body.permissionGroupId
        const hasChangedStatus = userData.status !== request.body.status
        if (hasChangedPermissionGroup || hasChangedStatus) {
          throw fastify.customErrors.superUserChange({
            origin: 'usersEdit',
          })
        }
      }

      // the group the user is in and the one they get, so no one takes over a user with more permissions than their own
      await requireHeldGroup(
        fastify,
        request,
        userData.permissionGroupId,
        'usersEdit',
      )
      if (request.body.permissionGroupId !== userData.permissionGroupId) {
        await requireHeldGroup(
          fastify,
          request,
          request.body.permissionGroupId,
          'usersEdit',
        )
      }

      // the username index doesn't know the nicknames, and the user may keep their own
      if (
        request.body.username !== userData.username &&
        (await usersRepository.isNameTaken(request.body.username, userData.id))
      ) {
        throw fastify.customErrors.usernameTaken({ origin: 'usersEdit' })
      }

      // the user is logged out everywhere, whoever knew the old password
      const passwordChangedAt = request.body.password
        ? passwordChangedNow()
        : null
      try {
        await usersRepository.update(userData.id, {
          ...request.body,
          ...(request.body.password
            ? {
                password: await bcrypt.hash(
                  request.body.password,
                  fastify.config[EnvironmentKey.APP_STATIC].password.bcryptCost,
                ),
                passwordChangedAt,
              }
            : { password: userData.password }),
        })
      } catch (error) {
        if (isDuplicateEntry(error, USERNAME_INDEX)) {
          throw fastify.customErrors.usernameTaken({ origin: 'usersEdit' })
        }
        throw error
      }

      // activating a registered user approves their sign-up, as the approve route does
      if (
        userData.status === UserStatus.REGISTERED &&
        request.body.status === UserStatus.ACTIVE
      ) {
        await fastify.notifier.notify(
          [userData.id],
          NotificationKey.SIGN_UP_APPROVED,
          {},
          request.user?.userId,
        )
      }

      // an admin who sets their own password here stays logged in in this session, like on the profile
      if (passwordChangedAt && request.user?.userId === userData.id) {
        await setSessionCookie(fastify, reply, {
          id: userData.id,
          username: request.body.username,
          permissionGroupId: request.body.permissionGroupId,
          isSuper: userData.isSuper,
          passwordChangedAt,
        })
      }
    },
  )
}

export default routes

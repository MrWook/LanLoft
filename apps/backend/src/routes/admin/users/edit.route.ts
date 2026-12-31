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
      400: { $ref: 'HttpError' },
      403: { $ref: 'HttpError' },
    },
  }

  fastify.put(
    '/:id',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'usersEdit',
        // a changed status decides whether the user is listed among the attendees, and one that isn't active frees the
        // user's seat and hands their help desk tickets back to the queue
        liveUpdateTopics: [
          LiveUpdateTopic.ATTENDEES,
          LiveUpdateTopic.USERS,
          LiveUpdateTopic.SEATING,
          LiveUpdateTopic.HELP_DESK,
          // the group and isSuper decide what the user holds
          LiveUpdateTopic.PERMISSIONS,
        ],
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

      const isSuper = request.body.isSuper ?? userData.isSuper
      // request.user is set by the jwtVerify of the authentication hook; only a super user edits a super user or
      // hands out the flag
      if (
        (userData.isSuper || isSuper !== userData.isSuper) &&
        !request.user?.isSuper
      ) {
        throw fastify.customErrors.superUserChange({
          origin: 'usersEdit',
        })
      }
      // a super user can't take the flag from themselves, so there is always one left
      if (
        userData.isSuper &&
        !isSuper &&
        request.user?.userId === userData.id
      ) {
        throw fastify.customErrors.superUserChange({
          origin: 'usersEdit',
        })
      }
      // a super user who stays one keeps their group and status; one who loses the flag gets them like any user
      if (userData.isSuper && isSuper) {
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

      // the user is logged out everywhere, whoever knew the old password; hashed before the name lock, which other
      // claims wait for
      const passwordChangedAt = request.body.password
        ? passwordChangedNow(userData.passwordChangedAt)
        : null
      const password = request.body.password
        ? await bcrypt.hash(
            request.body.password,
            fastify.config[EnvironmentKey.APP_STATIC].password.bcryptCost,
          )
        : userData.password
      // the fields this route edits, never the whole body
      const values = {
        username: request.body.username,
        status: request.body.status,
        permissionGroupId: request.body.permissionGroupId,
        mustChangePassword: request.body.mustChangePassword,
        isSuper,
        password,
        ...(passwordChangedAt ? { passwordChangedAt } : {}),
      }
      // the username index doesn't know the nicknames, so a new name is checked and taken under the name lock; the
      // user may keep their own
      const hasNewName = request.body.username !== userData.username
      const updateUser = async () => {
        try {
          if (hasNewName) {
            return await usersRepository.withNameLock(async (users) => {
              const isTaken = await users.isNameTaken(
                request.body.username,
                userData.id,
              )
              if (isTaken) {
                throw fastify.customErrors.usernameTaken({
                  origin: 'usersEdit',
                })
              }
              return await users.update(userData.id, values)
            })
          }
          return await usersRepository.update(userData.id, values)
        } catch (error) {
          if (isDuplicateEntry(error, USERNAME_INDEX)) {
            throw fastify.customErrors.usernameTaken({ origin: 'usersEdit' })
          }
          throw error
        }
      }
      // a user deleted since the read is neither updated nor told about an approval
      const updatedUser = await updateUser()
      if (!updatedUser) {
        throw fastify.customErrors.userNotFound({ origin: 'usersEdit' })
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
          isSuper,
          passwordChangedAt,
        })
      }
    },
  )
}

export default routes

import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import bcrypt from 'bcrypt'
import {
  editUserParamsSchema,
  editUserBodySchema,
  editUserPayloadSchema,
} from '@repo/shared/src/api/admin/users/editUser.schema'
import DownloadsRepository from '../../../db/repository/Downloads'
import UsersRepository from '../../../db/repository/Users'
import type { UsersTable } from '../../../db/schema/users'
import isDuplicateEntry from '../../../db/isDuplicateEntry'
import isMissingReference from '../../../db/isMissingReference'
import { EnvironmentKey } from '../../../fastify/plugins/env'
import { requireHeldGroup } from '../permission-groups/helper/requireHeldPermissions'
import { passwordChangedNow } from '../../../fastify/plugins/authenticate/passwordChangedAt'
import setSessionCookie from '../../authenticate/helper/setSessionCookie'
import { NotificationKey } from '../../../services/notifications/messages'
import { UserStatus } from '@repo/shared/src/api/typeList.schema'

const USERNAME_INDEX = 'username'
const PERMISSION_GROUP_FOREIGN_KEY =
  'users_permissionGroupId_permissionGroups_id_fk'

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
      404: { $ref: 'HttpError' },
      409: { $ref: 'HttpError' },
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
          // the username shows on these pages too (the announcements name their recipients and the scheduler of a
          // planned one), and a linked player of a user who isn't active falls back to the name the ETI reports
          LiveUpdateTopic.ANNOUNCEMENTS,
          LiveUpdateTopic.BOARD,
          LiveUpdateTopic.DUTY,
          LiveUpdateTopic.FOOD_RUNS,
          LiveUpdateTopic.PLAYING,
          LiveUpdateTopic.GAME_SEARCH,
          LiveUpdateTopic.TOURNAMENTS,
          LiveUpdateTopic.ORDERS,
          // the group and isSuper decide what the user holds, and the group list counts the users of each group
          LiveUpdateTopic.PERMISSIONS,
          LiveUpdateTopic.PERMISSION_GROUPS,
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

      // the user is logged out everywhere, whoever knew the old password; hashed before the name lock, which other
      // claims wait for
      const passwordChangedAt = request.body.password
        ? passwordChangedNow(userData.passwordChangedAt)
        : null
      const password = await (request.body.password
        ? bcrypt.hash(
            request.body.password,
            fastify.config[EnvironmentKey.APP_STATIC].password.bcryptCost,
          )
        : null)
      // the fields this route edits, never the whole body; the flag and the password only when the body has them, so
      // an edit without them never writes back a flag or a hash it read before a change
      // The collation ignores trailing spaces only, so a leading one would let a name pass the check next to the same
      // name without it
      const username = request.body.username.trim()
      const values = {
        username,
        status: request.body.status,
        permissionGroupId: request.body.permissionGroupId,
        mustChangePassword: request.body.mustChangePassword,
        ...(request.body.isSuper === undefined
          ? {}
          : { isSuper: request.body.isSuper }),
        ...(password ? { password } : {}),
        ...(passwordChangedAt ? { passwordChangedAt } : {}),
      }
      const { loaded } = request.body
      let previousStatus = userData.status
      let previousGroupId = userData.permissionGroupId
      let { isSuper } = userData

      // Every check runs on the locked row, so none passes on a value another edit changed meanwhile
      const checkUser = async (current: UsersTable, users: UsersRepository) => {
        if (
          current.status !== loaded.status ||
          current.permissionGroupId !== loaded.permissionGroupId ||
          current.mustChangePassword !== loaded.mustChangePassword ||
          current.isSuper !== loaded.isSuper
        ) {
          throw fastify.customErrors.userChanged({ origin: 'usersEdit' })
        }
        previousStatus = current.status
        previousGroupId = current.permissionGroupId
        isSuper = request.body.isSuper ?? current.isSuper
        // request.user is set by the jwtVerify of the authentication hook; only a super user edits a super user or
        // hands out the flag
        if (
          (current.isSuper || isSuper !== current.isSuper) &&
          !request.user?.isSuper
        ) {
          throw fastify.customErrors.superUserChange({ origin: 'usersEdit' })
        }
        if (current.isSuper && !isSuper) {
          // a super user can't take the flag from themselves, and the last one keeps it: two super users who take it
          // from each other at once would leave none, so the edits run one after the other under the name lock
          const otherSuperUsers = await users.countSuperUsers(current.id)
          if (request.user?.userId === current.id || otherSuperUsers === 0) {
            throw fastify.customErrors.superUserChange({ origin: 'usersEdit' })
          }
        }
        // a super user who stays one keeps their group and status; one who loses the flag gets them like any user
        if (
          current.isSuper &&
          isSuper &&
          (current.permissionGroupId !== request.body.permissionGroupId ||
            current.status !== request.body.status)
        ) {
          throw fastify.customErrors.superUserChange({ origin: 'usersEdit' })
        }

        // the group the user is in and the one they get, so no one takes over a user with more permissions than
        // their own
        await requireHeldGroup(
          fastify,
          request,
          current.permissionGroupId,
          'usersEdit',
        )
        if (request.body.permissionGroupId !== current.permissionGroupId) {
          await requireHeldGroup(
            fastify,
            request,
            request.body.permissionGroupId,
            'usersEdit',
          )
        }

        // the username index doesn't know the nicknames, so a new name is checked and taken under the name lock;
        // the user may keep their own
        if (username !== current.username) {
          const isTaken = await users.isNameTaken(username, current.id)
          if (isTaken) {
            throw fastify.customErrors.usernameTaken({ origin: 'usersEdit' })
          }
        }
      }

      // every edit runs under the name lock: a new name is claimed there, and the edits that take the flag of a
      // super user see each other there
      const updateUser = async () => {
        try {
          return await usersRepository.withNameLock(
            async (users) => await users.update(userData.id, values, checkUser),
          )
        } catch (error) {
          if (isDuplicateEntry(error, USERNAME_INDEX)) {
            throw fastify.customErrors.usernameTaken({ origin: 'usersEdit' })
          }
          // the group was removed after the requester's check, which takes an unknown group for the user group
          if (isMissingReference(error, PERMISSION_GROUP_FOREIGN_KEY)) {
            throw fastify.customErrors.permissionGroupNotFound({
              origin: 'usersEdit',
            })
          }
          throw error
        }
      }
      // The push names the must-have downloads, so a new user knows what to fetch before the party. The count is read
      // before the update, so a failing read fails the request while the user is still registered and the push is not
      // lost with an activation that is already saved. The locked row equals what the form loaded, or the update fails.
      const isActivation =
        loaded.status === UserStatus.REGISTERED &&
        request.body.status === UserStatus.ACTIVE
      let mustHaveCount = 0
      if (isActivation) {
        mustHaveCount = await new DownloadsRepository(
          fastify.db,
        ).countMustHaves()
      }
      // a user deleted since the read is neither updated nor told about an approval
      const updatedUser = await updateUser()
      if (!updatedUser) {
        throw fastify.customErrors.userNotFound({ origin: 'usersEdit' })
      }

      // A user who is no longer active or has another group would only lose their sockets, or the topics they hold,
      // on the next heartbeat
      const isDeactivated =
        previousStatus !== request.body.status &&
        request.body.status !== UserStatus.ACTIVE
      if (isDeactivated || previousGroupId !== request.body.permissionGroupId) {
        fastify.liveUpdates.closeUser(userData.id)
      }

      // activating a registered user approves their sign-up, as the approve route does
      if (
        previousStatus === UserStatus.REGISTERED &&
        request.body.status === UserStatus.ACTIVE
      ) {
        await fastify.notifier.notify(
          [userData.id],
          NotificationKey.SIGN_UP_APPROVED,
          { mustHaveCount },
          request.user?.userId,
        )
      }

      // an admin who sets their own password here stays logged in in this session, like on the profile
      if (passwordChangedAt && request.user?.userId === userData.id) {
        await setSessionCookie(
          fastify,
          reply,
          {
            id: userData.id,
            username,
            permissionGroupId: request.body.permissionGroupId,
            isSuper,
            passwordChangedAt,
          },
          // the view goes on, the password change is no reason to end it
          request.user.viewAs?.permissionGroupId,
        )
      }
    },
  )
}

export default routes

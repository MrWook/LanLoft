import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import bcrypt from 'bcrypt'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import {
  createUserBodySchema,
  createUserPayloadSchema,
} from '@repo/shared/src/api/admin/users/createUser.schema'
import UsersRepository from '../../../db/repository/Users'
import isDuplicateEntry from '../../../db/isDuplicateEntry'
import isMissingReference from '../../../db/isMissingReference'
import { EnvironmentKey } from '../../../fastify/plugins/env'
import { requireHeldGroup } from '../permission-groups/helper/requireHeldPermissions'

const USERNAME_INDEX = 'username'
const PERMISSION_GROUP_FOREIGN_KEY =
  'users_permissionGroupId_permissionGroups_id_fk'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Create user entry',
    tags: ['Users'],
    body: createUserBodySchema,
    response: {
      200: createUserPayloadSchema,
      400: { $ref: 'HttpError' },
      403: { $ref: 'HttpError' },
      404: { $ref: 'HttpError' },
    },
  }

  fastify.post(
    '',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'usersCreate',
        // an active user shows up in the attendee list
        liveUpdateTopics: [LiveUpdateTopic.ATTENDEES, LiveUpdateTopic.USERS],
      },
    },
    async (request) => {
      // request.user is set by the jwtVerify of the authentication hook
      if (request.body.isSuper && !request.user?.isSuper) {
        throw fastify.customErrors.superUserChange({ origin: 'usersCreate' })
      }
      await requireHeldGroup(
        fastify,
        request,
        request.body.permissionGroupId,
        'usersCreate',
      )
      const usersRepository = new UsersRepository(fastify.db)
      const passwordHashed = await bcrypt.hash(
        request.body.password,
        fastify.config[EnvironmentKey.APP_STATIC].password.bcryptCost,
      )
      // The collation ignores trailing spaces only, so a leading one would let a name pass the check next to the same
      // name without it
      const username = request.body.username.trim()
      // the username index doesn't know the nicknames, so the name is checked and taken under the name lock
      try {
        // the response schema leaves out the password hash
        return await usersRepository.withNameLock(async (users) => {
          const isTaken = await users.isNameTaken(username)
          if (isTaken) {
            throw fastify.customErrors.usernameTaken({ origin: 'usersCreate' })
          }
          // the fields this route sets, never the whole body
          return await users.create({
            username,
            password: passwordHashed,
            status: request.body.status,
            permissionGroupId: request.body.permissionGroupId,
            mustChangePassword: request.body.mustChangePassword,
            isSuper: request.body.isSuper ?? false,
          })
        })
      } catch (error) {
        if (isDuplicateEntry(error, USERNAME_INDEX)) {
          throw fastify.customErrors.usernameTaken({ origin: 'usersCreate' })
        }
        // the group was removed after the requester's check, which takes an unknown group for the user group
        if (isMissingReference(error, PERMISSION_GROUP_FOREIGN_KEY)) {
          throw fastify.customErrors.permissionGroupNotFound({
            origin: 'usersCreate',
          })
        }
        throw error
      }
    },
  )
}

export default routes

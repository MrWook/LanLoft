import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import bcrypt from 'bcrypt'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import {
  createUserBodySchema,
  createUserPayloadSchema,
} from '@repo/shared/src/api/admin/users/createUser.schema'
import UsersRepository from '../../../db/repository/Users'
import isDuplicateEntry from '../../../db/isDuplicateEntry'
import { EnvironmentKey } from '../../../fastify/plugins/env'
import { requireHeldGroup } from '../permission-groups/helper/requireHeldPermissions'

const USERNAME_INDEX = 'username'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Create user entry',
    tags: ['Users'],
    body: createUserBodySchema,
    response: {
      200: createUserPayloadSchema,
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
      // the username index doesn't know the nicknames, so the name is checked and taken under the name lock
      try {
        // the response schema leaves out the password hash
        return await usersRepository.withNameLock(async (users) => {
          if (await users.isNameTaken(request.body.username)) {
            throw fastify.customErrors.usernameTaken({ origin: 'usersCreate' })
          }
          return await users.create({
            ...request.body,
            password: passwordHashed,
            isSuper: false,
          })
        })
      } catch (error) {
        if (isDuplicateEntry(error, USERNAME_INDEX)) {
          throw fastify.customErrors.usernameTaken({ origin: 'usersCreate' })
        }
        throw error
      }
    },
  )
}

export default routes

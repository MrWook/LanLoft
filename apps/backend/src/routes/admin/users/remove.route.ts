import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import {
  removeUserParamsSchema,
  removeUserPayloadSchema,
} from '@repo/shared/src/api/admin/users/removeUser.schema'
import UsersRepository from '../../../db/repository/Users'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Remove user entry',
    tags: ['Users'],
    params: removeUserParamsSchema,
    response: {
      200: removeUserPayloadSchema,
      404: { $ref: 'HttpError' },
    },
  }

  fastify.delete(
    '/:id',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'usersDelete',
        // the user's game searches and memberships are deleted with them
        liveUpdateTopics: [LiveUpdateTopic.GAME_SEARCH],
      },
    },
    async (request) => {
      const usersRepository = new UsersRepository(fastify.db)

      const userData = await usersRepository.findById(request.params.id)
      if (userData?.isSuper) {
        throw fastify.customErrors.superUserDelete({
          origin: 'usersDelete',
        })
      }

      await usersRepository.remove(request.params.id)
    },
  )
}

export default routes

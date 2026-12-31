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
        // what refers to the user is deleted with them: their game searches and memberships, tournament team
        // memberships, seat, poll votes, their card and their place among the recipients of targeted announcements;
        // their orders and balance transactions stay, without a user, and so do their duty shifts; their board posts go, and the loans they hold are returned
        liveUpdateTopics: [
          LiveUpdateTopic.GAME_SEARCH,
          LiveUpdateTopic.TOURNAMENTS,
          LiveUpdateTopic.SEATING,
          LiveUpdateTopic.POLLS,
          LiveUpdateTopic.ANNOUNCEMENTS,
          LiveUpdateTopic.ORDERS,
          LiveUpdateTopic.ATTENDEES,
          LiveUpdateTopic.USERS,
          LiveUpdateTopic.BOARD,
          LiveUpdateTopic.DUTY,
          LiveUpdateTopic.HELP_DESK,
          LiveUpdateTopic.FOOD_RUNS,
        ],
      },
    },
    async (request) => {
      const result = await new UsersRepository(fastify.db).remove(
        request.params.id,
      )
      if (result === 'notFound') {
        throw fastify.customErrors.notFound({ origin: 'usersDelete' })
      }
      if (result === 'superUser') {
        throw fastify.customErrors.superUserDelete({
          origin: 'usersDelete',
        })
      }
      // the money on the balance would belong to nobody, so it is paid out first
      if (result === 'hasBalance') {
        throw fastify.customErrors.userHasBalance({ origin: 'usersDelete' })
      }
    },
  )
}

export default routes

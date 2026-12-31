import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import {
  removePollParamsSchema,
  removePollPayloadSchema,
} from '@repo/shared/src/api/general/poll/removePoll.schema'
import PollRepository from '../../../db/repository/Poll'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Remove a poll with its items and votes',
    tags: ['poll'],
    params: removePollParamsSchema,
    response: {
      200: removePollPayloadSchema,
      404: { $ref: 'HttpError' },
    },
  }
  fastify.delete(
    '/:id',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'pollDelete',
        liveUpdateTopics: [LiveUpdateTopic.POLLS],
      },
    },
    async (request) => {
      const pollRepository = new PollRepository(fastify.db)

      const isRemoved = await pollRepository.remove(request.params.id)
      if (!isRemoved) {
        throw fastify.customErrors.notFound({ origin: 'pollDelete' })
      }
    },
  )
}

export default routes

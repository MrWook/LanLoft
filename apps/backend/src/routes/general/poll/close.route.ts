import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import {
  closePollParamsSchema,
  closePollPayloadSchema,
} from '@repo/shared/src/api/general/poll/closePoll.schema'
import PollRepository from '../../../db/repository/Poll'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Close a poll before it expires',
    tags: ['poll'],
    params: closePollParamsSchema,
    response: {
      200: closePollPayloadSchema,
      404: { $ref: 'HttpError' },
    },
  }
  fastify.put(
    '/:id/close',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'pollClose',
        liveUpdateTopics: [LiveUpdateTopic.POLLS],
      },
    },
    async (request) => {
      const pollRepository = new PollRepository(fastify.db)

      const isClosed = await pollRepository.close(request.params.id, new Date())
      if (!isClosed) {
        throw fastify.customErrors.notFound({ origin: 'pollClose' })
      }
    },
  )
}

export default routes

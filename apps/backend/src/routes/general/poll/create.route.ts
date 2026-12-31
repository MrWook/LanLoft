import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import {
  createPollBodySchema,
  createPollPayloadSchema,
} from '@repo/shared/src/api/general/poll/createPoll.schema'
import PollRepository from '../../../db/repository/Poll'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Create a poll with its items',
    tags: ['poll'],
    body: createPollBodySchema,
    response: {
      200: createPollPayloadSchema,
      404: { $ref: 'HttpError' },
    },
  }

  fastify.post(
    '',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'pollCreate',
        liveUpdateTopics: [LiveUpdateTopic.POLLS],
      },
    },
    async (request) => {
      const pollRepository = new PollRepository(fastify.db)

      return await pollRepository.create(
        {
          title: request.body.title.trim(),
          description: request.body.description.trim(),
          expires: new Date(request.body.expires),
          createdAt: new Date(),
          multiSelect: request.body.multiSelect,
        },
        request.body.items.map((name) => name.trim()),
      )
    },
  )
}

export default routes

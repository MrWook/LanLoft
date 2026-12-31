import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import {
  votePollBodySchema,
  votePollParamsSchema,
  votePollPayloadSchema,
} from '@repo/shared/src/api/general/poll/votePoll.schema'
import PollRepository from '../../../db/repository/Poll'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Vote on a poll, a vote is final',
    tags: ['poll'],
    params: votePollParamsSchema,
    body: votePollBodySchema,
    response: {
      200: votePollPayloadSchema,
      404: { $ref: 'HttpError' },
    },
  }

  fastify.post(
    '/:id/vote',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'pollVote',
        liveUpdateTopics: [LiveUpdateTopic.POLLS],
      },
    },
    async (request) => {
      // request.user is set by the jwtVerify of the authentication hook
      const userId = request.user?.userId
      if (!userId) {
        throw fastify.customErrors.authenticationNeeded({ origin: 'pollVote' })
      }

      const pollRepository = new PollRepository(fastify.db)
      const poll = await pollRepository.findDetails(request.params.id)
      if (!poll) {
        throw fastify.customErrors.notFound({ origin: 'pollVote' })
      }
      if (poll.expires <= new Date()) {
        throw fastify.customErrors.pollExpired({ origin: 'pollVote' })
      }

      const { itemIds } = request.body
      const pollItemIds = poll.items.map((item) => item.id)
      const hasForeignItem = itemIds.some((id) => !pollItemIds.includes(id))
      if (hasForeignItem || (!poll.multiSelect && itemIds.length !== 1)) {
        throw fastify.customErrors.paramsInvalid({ origin: 'pollVote' })
      }

      const voted = await pollRepository.vote(poll.id, userId, itemIds)
      if (!voted) {
        throw fastify.customErrors.pollAlreadyVoted({ origin: 'pollVote' })
      }
    },
  )
}

export default routes

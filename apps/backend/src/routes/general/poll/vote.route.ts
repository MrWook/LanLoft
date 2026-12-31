import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import {
  votePollBodySchema,
  votePollParamsSchema,
  votePollPayloadSchema,
} from '@repo/shared/src/api/general/poll/votePoll.schema'
import PollRepository from '../../../db/repository/Poll'
import requireRequestUser from '../../gaming/tournaments/helper/requireRequestUser'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Vote on a poll, a vote is final',
    tags: ['poll'],
    params: votePollParamsSchema,
    body: votePollBodySchema,
    response: {
      200: votePollPayloadSchema,
      400: { $ref: 'HttpError' },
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
      const { userId } = requireRequestUser(fastify, request, 'pollVote')

      const pollRepository = new PollRepository(fastify.db)
      const poll = await pollRepository.findDetails(request.params.id)
      if (!poll) {
        throw fastify.customErrors.notFound({ origin: 'pollVote' })
      }
      const now = new Date()
      if (poll.expires <= now) {
        throw fastify.customErrors.pollExpired({ origin: 'pollVote' })
      }

      const { itemIds } = request.body
      const pollItemIds = poll.items.map((item) => item.id)
      const hasForeignItem = itemIds.some((id) => !pollItemIds.includes(id))
      if (hasForeignItem || (!poll.multiSelect && itemIds.length !== 1)) {
        throw fastify.customErrors.paramsInvalid({ origin: 'pollVote' })
      }

      const result = await pollRepository.vote(poll.id, userId, itemIds, now)
      switch (result) {
        case 'voted':
          return
        case 'notFound':
          throw fastify.customErrors.notFound({ origin: 'pollVote' })
        case 'expired':
          throw fastify.customErrors.pollExpired({ origin: 'pollVote' })
        case 'alreadyVoted':
          throw fastify.customErrors.pollAlreadyVoted({ origin: 'pollVote' })
        case 'itemsInvalid':
          throw fastify.customErrors.paramsInvalid({ origin: 'pollVote' })
        case 'userMissing':
          throw fastify.customErrors.userNotFound({ origin: 'pollVote' })
        default: {
          const unreachable: never = result
          throw new Error(`Unhandled result ${JSON.stringify(unreachable)}`)
        }
      }
    },
  )
}

export default routes

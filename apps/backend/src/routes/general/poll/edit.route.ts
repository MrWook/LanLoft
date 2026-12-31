import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import {
  editPollParamsSchema,
  editPollBodySchema,
  editPollPayloadSchema,
} from '@repo/shared/src/api/general/poll/editPoll.schema'
import PollRepository from '../../../db/repository/Poll'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Edit a poll and its items',
    tags: ['poll'],
    params: editPollParamsSchema,
    body: editPollBodySchema,
    response: {
      200: editPollPayloadSchema,
      400: { $ref: 'HttpError' },
      404: { $ref: 'HttpError' },
    },
  }

  fastify.put(
    '/:id',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'pollEdit',
        liveUpdateTopics: [LiveUpdateTopic.POLLS],
      },
    },
    async (request) => {
      const pollRepository = new PollRepository(fastify.db)

      const poll = await pollRepository.findDetails(request.params.id)
      if (!poll) {
        throw fastify.customErrors.notFound({ origin: 'pollEdit' })
      }

      // the votes of a multiple choice poll would not fit a single choice one and the other way round
      if (poll.voters > 0 && poll.multiSelect !== request.body.multiSelect) {
        throw fastify.customErrors.pollMultiSelectLocked({
          origin: 'pollEdit',
        })
      }

      const pollItemIds = poll.items.map((item) => item.id)
      const keptIds = request.body.items.flatMap((item) =>
        item.id === undefined ? [] : [item.id],
      )
      const hasForeignItem = keptIds.some((id) => !pollItemIds.includes(id))
      if (hasForeignItem || new Set(keptIds).size !== keptIds.length) {
        throw fastify.customErrors.paramsInvalid({ origin: 'pollEdit' })
      }

      // Checked again under the poll's lock, a vote or a removal can come in since the read above
      const result = await pollRepository.update(
        poll.id,
        {
          title: request.body.title.trim(),
          description: request.body.description.trim(),
          expires: new Date(request.body.expires),
          multiSelect: request.body.multiSelect,
        },
        request.body.items.map((item) => ({ ...item, name: item.name.trim() })),
      )
      if (result === 'notFound') {
        throw fastify.customErrors.notFound({ origin: 'pollEdit' })
      }
      if (result === 'multiSelectLocked') {
        throw fastify.customErrors.pollMultiSelectLocked({
          origin: 'pollEdit',
        })
      }

      return { id: poll.id }
    },
  )
}

export default routes

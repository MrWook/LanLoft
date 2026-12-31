import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import {
  removePlayingMachineParamsSchema,
  removePlayingPayloadSchema,
} from '@repo/shared/src/api/gaming/playing/removePlaying.schema'

const schema = {
  description:
    'End the open session of one player, e.g. one whose machine crashed during a game',
  tags: ['playing'],
  params: removePlayingMachineParamsSchema,
  response: {
    200: removePlayingPayloadSchema,
    404: { $ref: 'HttpError' },
  },
}

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  fastify.route({
    method: 'DELETE',
    url: '/player/:id',
    schema,
    config: { isPermissionNeeded: true, name: 'deletePlayingMachine' },
    handler: async (request) => {
      const isRemoved = await fastify.playingService.endPlayer(
        request.params.id,
      )
      if (!isRemoved) {
        throw fastify.customErrors.notFound({ origin: 'deletePlayingMachine' })
      }
    },
  })
}

export default routes

import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import {
  removePlayingParamsSchema,
  removePlayingPayloadSchema,
} from '@repo/shared/src/api/gaming/playing/removePlaying.schema'

const schema = {
  description: 'End the open sessions of every player of a specific game',
  tags: ['playing'],
  params: removePlayingParamsSchema,
  response: {
    200: removePlayingPayloadSchema,
    404: { $ref: 'HttpError' },
  },
}

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  fastify.route({
    method: 'DELETE',
    url: '/:etiGameId',
    schema,
    config: { isPermissionNeeded: true, name: 'deletePlaying' },
    handler: async (request) => {
      const isRemoved = await fastify.playingService.endGame(
        request.params.etiGameId,
      )
      if (!isRemoved) {
        throw fastify.customErrors.notFound({ origin: 'deletePlaying' })
      }
    },
  })
}

export default routes

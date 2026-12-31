import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import {
  removePlayingParamsSchema,
  removePlayingPayloadSchema,
} from '@repo/shared/src/api/gaming/playing/removePlaying.schema'

const schema = {
  description: 'Delete all playing entries for a specific game',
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
    url: '/playing/:gamedigId',
    schema,
    config: { isPermissionNeeded: true, name: 'deletePlaying' },
    handler: async (request) => {
      await fastify.playingService.remove(request.params.gamedigId)
    },
  })
}

export default routes

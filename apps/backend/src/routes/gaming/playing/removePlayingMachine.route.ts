import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import {
  removePlayingMachineParamsSchema,
  removePlayingPayloadSchema,
} from '@repo/shared/src/api/gaming/playing/removePlaying.schema'

const schema = {
  description:
    'Delete the playing entry of one machine, e.g. one that crashed during a game',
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
    url: '/machine/:hash',
    schema,
    config: { isPermissionNeeded: true, name: 'deletePlayingMachine' },
    handler: async (request) => {
      const isRemoved = await fastify.playingService.removeMachine(
        request.params.hash,
      )
      if (!isRemoved) {
        throw fastify.customErrors.notFound({ origin: 'deletePlayingMachine' })
      }
    },
  })
}

export default routes

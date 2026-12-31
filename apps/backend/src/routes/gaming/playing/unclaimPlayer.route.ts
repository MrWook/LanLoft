import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import {
  playerLinkParamsSchema,
  playerLinkPayloadSchema,
} from '@repo/shared/src/api/gaming/playing/playerLink.schema'
import EtiPlayerLinksRepository from '../../../db/repository/EtiPlayerLinks'
import requireRequestUser from '../tournaments/helper/requireRequestUser'

const schema = {
  description: 'Remove the link of a player to the calling user',
  tags: ['playing'],
  params: playerLinkParamsSchema,
  response: {
    204: playerLinkPayloadSchema,
    404: { $ref: 'HttpError' },
  },
}

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  fastify.route({
    method: 'DELETE',
    url: '/player/:id/claim',
    schema,
    config: { isPermissionNeeded: true, name: 'playingClaim' },
    handler: async (request, reply) => {
      const user = requireRequestUser(fastify, request, 'playingClaim')
      const repository = new EtiPlayerLinksRepository(fastify.db)
      // a link of someone else counts as none, so a user learns nothing about the links of others
      const isUnclaimed = await repository.unclaim(
        request.params.id,
        user.userId,
      )
      if (!isUnclaimed) {
        throw fastify.customErrors.notFound({ origin: 'playingClaim' })
      }
      fastify.playingService.notifyChanged()
      return reply.code(204).send(null)
    },
  })
}

export default routes

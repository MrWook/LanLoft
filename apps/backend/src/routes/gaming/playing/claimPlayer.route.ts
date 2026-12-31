import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import {
  playerLinkParamsSchema,
  playerLinkPayloadSchema,
} from '@repo/shared/src/api/gaming/playing/playerLink.schema'
import EtiPlayerLinksRepository from '../../../db/repository/EtiPlayerLinks'
import requireRequestUser from '../tournaments/helper/requireRequestUser'

const schema = {
  description: 'Link a player of the playing list to the calling user',
  tags: ['playing'],
  params: playerLinkParamsSchema,
  response: {
    204: playerLinkPayloadSchema,
    404: { $ref: 'HttpError' },
    409: { $ref: 'HttpError' },
  },
}

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  fastify.route({
    method: 'POST',
    url: '/player/:id/claim',
    schema,
    config: { isPermissionNeeded: true, name: 'playingClaim' },
    handler: async (request, reply) => {
      const { id } = request.params
      const { userId } = requireRequestUser(fastify, request, 'playingClaim')
      const repository = new EtiPlayerLinksRepository(fastify.db)

      const isClaimed = await repository.claim(id, userId)
      if (isClaimed) {
        fastify.playingService.notifyChanged()
        return reply.code(204).send(null)
      }

      // The claim changed nothing: the player is unknown, linked to another active user, or already the caller's own,
      // as after a second click from another tab. A player without a link, or with one of a user who is not active,
      // would have been claimed, so without a link it is unknown.
      const link = await repository.findByPlayerId(id)
      if (!link) {
        throw fastify.customErrors.notFound({ origin: 'playingClaim' })
      }
      if (link.userId !== userId) {
        throw fastify.customErrors.playerAlreadyLinked({
          origin: 'playingClaim',
        })
      }
      return reply.code(204).send(null)
    },
  })
}

export default routes

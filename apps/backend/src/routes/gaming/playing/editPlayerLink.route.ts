import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { UserStatus } from '@repo/shared/src/api/typeList.schema'
import {
  editPlayerLinkBodySchema,
  playerLinkParamsSchema,
  playerLinkPayloadSchema,
} from '@repo/shared/src/api/gaming/playing/playerLink.schema'
import EtiPlayerLinksRepository from '../../../db/repository/EtiPlayerLinks'
import UsersRepository from '../../../db/repository/Users'

const schema = {
  description: 'Link a player to any user, or clear its link',
  tags: ['playing'],
  params: playerLinkParamsSchema,
  body: editPlayerLinkBodySchema,
  response: {
    204: playerLinkPayloadSchema,
    400: { $ref: 'HttpError' },
    404: { $ref: 'HttpError' },
  },
}

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  fastify.route({
    method: 'PUT',
    url: '/player/:id/link',
    schema,
    config: { isPermissionNeeded: true, name: 'playingLinkEdit' },
    handler: async (request, reply) => {
      const { userId } = request.body
      // The picker offers the active users only, and the list shows no other, so a link never names one of them.
      if (userId !== null) {
        const user = await new UsersRepository(fastify.db).findById(userId)
        if (user?.status !== UserStatus.ACTIVE) {
          throw fastify.customErrors.notFound({ origin: 'playingLinkEdit' })
        }
      }

      const repository = new EtiPlayerLinksRepository(fastify.db)
      const isSet = await repository.set(request.params.id, userId)
      if (!isSet) {
        throw fastify.customErrors.notFound({ origin: 'playingLinkEdit' })
      }
      fastify.playingService.notifyChanged()
      return reply.code(204).send(null)
    },
  })
}

export default routes

import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { emptyResponseTypebox } from '@repo/shared/src/api/emptyResponse.schema'
import { gameFollowParamsTypebox } from '@repo/shared/src/api/profile/gameFollows.schema'
import GameFollowsRepository from '../../db/repository/GameFollows'
import requireRequestUser from '../gaming/tournaments/helper/requireRequestUser'

const ROUTE_NAME = 'gameFollow'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'Unfollow a game. Unfollowing a game that is not followed changes nothing',
    tags: ['profile'],
    params: gameFollowParamsTypebox,
    response: {
      204: emptyResponseTypebox,
    },
  }

  fastify.delete(
    '/game-follows/:gameName',
    {
      schema,
      // Which games someone follows is private, so it is no record for the admins
      config: { isPermissionNeeded: true, name: ROUTE_NAME, audit: false },
    },
    async (request, reply) => {
      const { userId } = requireRequestUser(fastify, request, ROUTE_NAME)
      await new GameFollowsRepository(fastify.db).remove(
        userId,
        request.params.gameName,
      )
      return reply.code(204).send(null)
    },
  )
}

export default routes

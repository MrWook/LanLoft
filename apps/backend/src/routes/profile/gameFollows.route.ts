import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { gameFollowsPayloadSchema } from '@repo/shared/src/api/profile/gameFollows.schema'
import GameFollowsRepository from '../../db/repository/GameFollows'
import requireRequestUser from '../gaming/tournaments/helper/requireRequestUser'

const ROUTE_NAME = 'gameFollow'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'List the games the logged in user follows',
    tags: ['profile'],
    response: {
      200: gameFollowsPayloadSchema,
    },
  }

  fastify.get(
    '/game-follows',
    {
      schema,
      // Which games someone follows is private, so it is no record for the admins
      config: { isPermissionNeeded: true, name: ROUTE_NAME, audit: false },
    },
    async (request) => {
      const { userId } = requireRequestUser(fastify, request, ROUTE_NAME)
      return await new GameFollowsRepository(fastify.db).findByUser(userId)
    },
  )
}

export default routes

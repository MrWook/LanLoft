import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { listGamesPayloadSchema } from '@repo/shared/src/api/admin/games/listGames.schema'
import GamesRepository from '../../../db/repository/Games'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'List all games',
    tags: ['Games'],
    response: {
      200: listGamesPayloadSchema,
      404: { $ref: 'HttpError' },
    },
  }

  fastify.get(
    '',
    { schema, config: { isPermissionNeeded: true, name: 'gamesList' } },
    async () => {
      const gamesRepository = new GamesRepository(fastify.db)
      return await gamesRepository.findAll()
    },
  )
}

export default routes

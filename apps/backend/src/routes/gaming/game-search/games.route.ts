import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { gameSearchGamesPayloadSchema } from '@repo/shared/src/api/gaming/gameSearch/gameSearchGames.schema'
import GamesRepository from '../../../db/repository/Games'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'List the games a game search can name',
    tags: ['gameSearch'],
    response: {
      200: gameSearchGamesPayloadSchema,
      404: { $ref: 'HttpError' },
    },
  }
  fastify.get(
    '/games',
    { schema, config: { isPermissionNeeded: false, name: 'gameSearchGames' } },
    async () => {
      const games = await new GamesRepository(fastify.db).findAll()

      return games
        .map((game) => ({ name: game.name, etiId: game.etiId }))
        .sort((a, b) => a.name.localeCompare(b.name))
    },
  )
}

export default routes

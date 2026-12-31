import { FastifyPluginAsyncTypebox, Type } from '@fastify/type-provider-typebox'
import GameServersRepository from '../../../db/repository/GameServers'
import emptyResponseTypebox from '../../../helper/emptyResponseTypebox'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Remove game server entry',
    tags: ['GameServers'],
    params: Type.Object({
      id: Type.Number(),
    }),
    response: {
      200: emptyResponseTypebox,
      404: { $ref: 'HttpError' },
    },
  }

  fastify.delete(
    '/game-server/:id',
    { schema, config: { isPermissionNeeded: true, name: 'gameServerDelete' } },
    async (request) => {
      const gameServersRepository = new GameServersRepository(fastify.db)
      await gameServersRepository.remove(request.params.id)
    },
  )
}

export default routes

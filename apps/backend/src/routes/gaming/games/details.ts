import { FastifyPluginAsyncTypebox, Type } from '@fastify/type-provider-typebox'
import { selectListsSchema } from '../../../db/schema/independent/list'
import ListsRepository from '../../../db/repository/List'

const schema = {
  description: 'Details of a game',
  tags: ['games'],
  params: Type.Object({
    id: Type.Number(),
  }),
  response: {
    200: selectListsSchema,
    404: { $ref: 'HttpError' },
  },
}

// TODO we probably need to get this by a slugifyed url so we need a separated table?
const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  fastify.get(
    '/games/:id',
    { schema, config: { isPermissionNeeded: false, name: 'gameDetails' } },
    async (request) => {
      const listRepository = new ListsRepository(fastify.db)

      const games = await listRepository.findById(request.params.id)
      if (games.length === 0) {
        throw fastify.customErrors.notFound({
          origin: 'getGameDetails',
        })
      }
      return games[0]
    },
  )
}

export default routes

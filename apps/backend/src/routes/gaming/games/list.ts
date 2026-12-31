import { FastifyPluginAsyncTypebox, Type } from '@fastify/type-provider-typebox'
import {
  ListTypes,
  selectListsSchema,
} from '../../../db/schema/independent/list'
import ListsRepository from '../../../db/repository/List'

const schema = {
  description: 'List games',
  tags: ['games'],
  querystring: Type.Object({
    language: Type.String(),
  }),
  response: {
    200: selectListsSchema,
    404: { $ref: 'HttpError' },
  },
}
const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  fastify.get(
    '/games',
    { schema, config: { isPermissionNeeded: false, name: 'gamesList' } },
    async (request) => {
      const listRepository = new ListsRepository(fastify.db)

      // TODO we need to response with a slugified name for an url
      return await listRepository.find(request.query.language, ListTypes.GAME)
    },
  )
}

export default routes

import { FastifyPluginAsyncTypebox, Type } from '@fastify/type-provider-typebox'
import {
  ListTypes,
  selectListsSchema,
} from '@repo/shared/src/db/schema/independent/list'
import ListsRepository from '../../../db/repository/List'

const schema = {
  description: 'List rules',
  tags: ['rules'],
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
    '',
    { schema, config: { isPermissionNeeded: false, name: 'rulesList' } },
    async (request) => {
      const listRepository = new ListsRepository(fastify.db)

      return await listRepository.find(request.query.language, ListTypes.RULE)
    },
  )
}

export default routes

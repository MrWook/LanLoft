import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import {
  listRulesPayloadSchema,
  listRulesQuerystringSchema,
} from '@repo/shared/src/api/general/rules/listRules.schema'
import ListsRepository from '../../../db/repository/List'
import { ListTypes } from '../../../db/schema/independent/list'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'List rules',
    tags: ['rules'],
    querystring: listRulesQuerystringSchema,
    response: {
      200: listRulesPayloadSchema,
      404: { $ref: 'HttpError' },
    },
  }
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

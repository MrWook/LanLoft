import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import {
  removeRuleParamsSchema,
  removeRulePayloadSchema,
} from '@repo/shared/src/api/general/rules/removeRule.schema'
import ListsRepository from '../../../db/repository/List'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Remove rules entry',
    tags: ['rules'],
    params: removeRuleParamsSchema,
    response: {
      200: removeRulePayloadSchema,
      404: { $ref: 'HttpError' },
    },
  }
  fastify.delete(
    '/:id',
    { schema, config: { isPermissionNeeded: true, name: 'rulesDelete' } },
    async (request) => {
      const listRepository = new ListsRepository(fastify.db)

      await listRepository.remove(request.params.id)
    },
  )
}

export default routes

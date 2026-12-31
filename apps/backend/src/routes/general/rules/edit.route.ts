import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import {
  editRuleParamsSchema,
  editRuleBodySchema,
  editRulePayloadSchema,
} from '@repo/shared/src/api/general/rules/editRule.schema'
import ListsRepository from '../../../db/repository/List'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Edit rules entry',
    tags: ['rules'],
    params: editRuleParamsSchema,
    body: editRuleBodySchema,
    response: {
      200: editRulePayloadSchema,
      404: { $ref: 'HttpError' },
    },
  }

  fastify.put(
    '/:id',
    { schema, config: { isPermissionNeeded: true, name: 'rulesEdit' } },
    async (request) => {
      const listRepository = new ListsRepository(fastify.db)

      await listRepository.update(request.params.id, request.body)
    },
  )
}

export default routes

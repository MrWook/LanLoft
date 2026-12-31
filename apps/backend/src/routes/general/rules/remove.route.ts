import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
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
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'rulesDelete',
        liveUpdateTopics: [LiveUpdateTopic.RULES],
      },
    },
    async (request) => {
      const listRepository = new ListsRepository(fastify.db)

      const isRemoved = await listRepository.remove(request.params.id)
      if (!isRemoved) {
        throw fastify.customErrors.notFound({ origin: 'rulesDelete' })
      }
    },
  )
}

export default routes

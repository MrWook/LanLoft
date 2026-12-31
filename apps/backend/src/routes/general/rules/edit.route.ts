import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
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
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'rulesEdit',
        liveUpdateTopics: [LiveUpdateTopic.RULES],
      },
    },
    async (request) => {
      const listRepository = new ListsRepository(fastify.db)

      // the type is left out on purpose, a rule must not become a game entry
      const updated = await listRepository.update(request.params.id, {
        text: request.body.text,
        language: request.body.language,
      })
      if (!updated) {
        throw fastify.customErrors.notFound({ origin: 'rulesEdit' })
      }
    },
  )
}

export default routes

import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { emptyResponseTypebox } from '@repo/shared/src/api/emptyResponse.schema'
import { orderRulesBodySchema } from '@repo/shared/src/api/general/rules/orderRules.schema'
import ListsRepository from '../../../db/repository/List'
import { ListTypes } from '../../../db/schema/independent/list'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'Set the order of the rules of a language, the ids name every rule of it',
    tags: ['rules'],
    body: orderRulesBodySchema,
    response: {
      200: emptyResponseTypebox,
      400: { $ref: 'HttpError' },
    },
  }

  // Moving a rule is editing the list, so it needs no permission of its own.
  fastify.put(
    '/order',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'rulesEdit',
        liveUpdateTopics: [LiveUpdateTopic.RULES],
      },
    },
    async (request) => {
      const result = await new ListsRepository(fastify.db).reorder(
        request.body.language,
        ListTypes.RULE,
        request.body.ids,
      )
      if (result === 'mismatch') {
        throw fastify.customErrors.ruleOrderMismatch({ origin: 'rulesEdit' })
      }
      return {}
    },
  )
}

export default routes

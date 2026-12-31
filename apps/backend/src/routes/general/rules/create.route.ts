import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { ListTypes } from '../../../db/schema/independent/list'
import {
  createRuleBodySchema,
  createRulePayloadSchema,
} from '@repo/shared/src/api/general/rules/createRule.schema'
import ListsRepository from '../../../db/repository/List'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Create rules entry',
    tags: ['rules'],
    body: createRuleBodySchema,
    response: {
      200: createRulePayloadSchema,
      404: { $ref: 'HttpError' },
    },
  }

  fastify.post(
    '',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'rulesCreate',
        liveUpdateTopics: [LiveUpdateTopic.RULES],
      },
    },
    async (request) => {
      const listRepository = new ListsRepository(fastify.db)

      return await listRepository.create({
        ...request.body,
        type: ListTypes.RULE,
      })
    },
  )
}

export default routes

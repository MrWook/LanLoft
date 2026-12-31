import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { emptyResponseTypebox } from '@repo/shared/src/api/emptyResponse.schema'
import { helpDeskReplyOrderBodySchema } from '@repo/shared/src/api/admin/helpDeskReplies/helpDeskReplies.schema'
import HelpDeskRepliesRepository from '../../../db/repository/HelpDeskReplies'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'Set the order of the saved answers of a language, the ids name every answer of it',
    tags: ['help-desk'],
    body: helpDeskReplyOrderBodySchema,
    response: {
      200: emptyResponseTypebox,
      400: { $ref: 'HttpError' },
      409: { $ref: 'HttpError' },
    },
  }

  fastify.put(
    '/order',
    {
      schema,
      config: { isPermissionNeeded: true, name: 'helpDeskRepliesManage' },
    },
    async (request) => {
      const isReordered = await new HelpDeskRepliesRepository(
        fastify.db,
      ).reorder(request.body.language, request.body.ids)
      if (!isReordered) {
        throw fastify.customErrors.helpDeskReplyOrderMismatch({
          origin: 'helpDeskRepliesManage',
        })
      }
      return {}
    },
  )
}

export default routes

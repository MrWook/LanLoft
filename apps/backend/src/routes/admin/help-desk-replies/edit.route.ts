import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { emptyResponseTypebox } from '@repo/shared/src/api/emptyResponse.schema'
import {
  helpDeskReplyEditBodySchema,
  helpDeskReplyParamsSchema,
} from '@repo/shared/src/api/admin/helpDeskReplies/helpDeskReplies.schema'
import HelpDeskRepliesRepository from '../../../db/repository/HelpDeskReplies'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Change the title and the text of a saved answer',
    tags: ['help-desk'],
    params: helpDeskReplyParamsSchema,
    body: helpDeskReplyEditBodySchema,
    response: {
      200: emptyResponseTypebox,
      400: { $ref: 'HttpError' },
      404: { $ref: 'HttpError' },
    },
  }

  fastify.put(
    '/:id',
    {
      schema,
      config: { isPermissionNeeded: true, name: 'helpDeskRepliesManage' },
    },
    async (request) => {
      const isUpdated = await new HelpDeskRepliesRepository(fastify.db).update(
        request.params.id,
        request.body,
      )
      if (!isUpdated) {
        throw fastify.customErrors.notFound({
          origin: 'helpDeskRepliesManage',
        })
      }
      return {}
    },
  )
}

export default routes

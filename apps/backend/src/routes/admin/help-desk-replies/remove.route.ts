import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { emptyResponseTypebox } from '@repo/shared/src/api/emptyResponse.schema'
import { helpDeskReplyParamsSchema } from '@repo/shared/src/api/admin/helpDeskReplies/helpDeskReplies.schema'
import HelpDeskRepliesRepository from '../../../db/repository/HelpDeskReplies'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Delete a saved answer; closed tickets keep the text they got',
    tags: ['help-desk'],
    params: helpDeskReplyParamsSchema,
    response: {
      200: emptyResponseTypebox,
      404: { $ref: 'HttpError' },
    },
  }

  fastify.delete(
    '/:id',
    {
      schema,
      config: { isPermissionNeeded: true, name: 'helpDeskRepliesManage' },
    },
    async (request) => {
      const isRemoved = await new HelpDeskRepliesRepository(fastify.db).remove(
        request.params.id,
      )
      if (!isRemoved) {
        throw fastify.customErrors.notFound({
          origin: 'helpDeskRepliesManage',
        })
      }
      return {}
    },
  )
}

export default routes

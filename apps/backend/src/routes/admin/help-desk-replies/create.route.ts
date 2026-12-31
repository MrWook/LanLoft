import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import {
  helpDeskReplyCreateBodySchema,
  helpDeskReplyEntrySchema,
} from '@repo/shared/src/api/admin/helpDeskReplies/helpDeskReplies.schema'
import HelpDeskRepliesRepository from '../../../db/repository/HelpDeskReplies'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Save an answer of the help desk at the end of its language',
    tags: ['help-desk'],
    body: helpDeskReplyCreateBodySchema,
    response: {
      200: helpDeskReplyEntrySchema,
      400: { $ref: 'HttpError' },
    },
  }

  fastify.post(
    '',
    {
      schema,
      config: { isPermissionNeeded: true, name: 'helpDeskRepliesManage' },
    },
    async (request) =>
      await new HelpDeskRepliesRepository(fastify.db).create(request.body),
  )
}

export default routes

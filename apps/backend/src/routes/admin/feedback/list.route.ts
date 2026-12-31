import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { listFeedbackPayload } from '@repo/shared/src/db/schema/independent/feedback'
import FeedbackRepository from '../../../db/repository/Feedback'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Returns feedback entries',
    tags: ['feedback'],
    response: {
      200: listFeedbackPayload,
      404: { $ref: 'HttpError' },
    },
  }

  fastify.get(
    '',
    { schema, config: { isPermissionNeeded: true, name: 'feedbackList' } },
    async () => {
      const feedbackRepository = new FeedbackRepository(fastify.db)
      return await feedbackRepository.findAll()
    },
  )
}

export default routes

import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { selectFeedbackSchema } from '../../../db/schema/independent/feedback'
import FeedbackRepository from '../../../db/repository/Feedback'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Returns feedback entries',
    tags: ['feedback'],
    response: {
      200: selectFeedbackSchema,
      404: { $ref: 'HttpError' },
    },
  }

  fastify.get(
    '/feedback',
    { schema, config: { isPermissionNeeded: true, name: 'feedbackList' } },
    async () => {
      const feedbackRepository = new FeedbackRepository(fastify.db)
      return await feedbackRepository.findAll()
    },
  )
}

export default routes

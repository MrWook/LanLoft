import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { listFeedbackPayloadSchema } from '@repo/shared/src/api/admin/feedback/listFeedback.schema'
import FeedbackRepository from '../../../db/repository/Feedback'
import { toFeedbackEntry } from '../../../services/feedback/feedbackRatings'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'Returns the feedback entries and the average of every rating scale',
    tags: ['feedback'],
    response: {
      200: listFeedbackPayloadSchema,
      404: { $ref: 'HttpError' },
    },
  }

  fastify.get(
    '',
    { schema, config: { isPermissionNeeded: true, name: 'feedbackList' } },
    async () => {
      const feedbackRepository = new FeedbackRepository(fastify.db)
      const rows = await feedbackRepository.findAll()
      const summary = await feedbackRepository.summary()
      return { entries: rows.map(toFeedbackEntry), summary }
    },
  )
}

export default routes

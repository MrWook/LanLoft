import type { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import feedbackTable, {
  selectFeedbackSchema,
} from '../../db/schema/independent/feedback'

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
      return await fastify.db.select().from(feedbackTable)
    },
  )
}

export default routes

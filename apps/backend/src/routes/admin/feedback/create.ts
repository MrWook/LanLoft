import { FastifyPluginAsyncTypebox, Type } from '@fastify/type-provider-typebox'
import { insertFeedbackSchema } from '../../../db/schema/independent/feedback'
import FeedbackRepository from '../../../db/repository/Feedback'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Creates a feedback',
    tags: ['feedback'],
    body: Type.Omit(insertFeedbackSchema, ['id']),
    response: {
      200: insertFeedbackSchema,
      404: { $ref: 'HttpError' },
    },
  }

  fastify.post(
    '/feedback',
    { schema, config: { isPermissionNeeded: true, name: 'feedbackCreate' } },
    async (request) => {
      const feedbackRepository = new FeedbackRepository(fastify.db)
      const result = await feedbackRepository.create({
        ...request.body,
        createdAt: new Date(request.body.createdAt),
      })
      return {
        ...result,
        createdAt: result.createdAt.toISOString(),
      }
    },
  )
}

export default routes

// curl  -H "Authorization: asd" localhost:3000/feedback

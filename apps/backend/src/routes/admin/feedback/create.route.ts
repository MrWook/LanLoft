import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import {
  createFeedbackBodySchema,
  createFeedbackPayloadSchema,
} from '@repo/shared/src/api/admin/feedback/createFeedback.schema'
import FeedbackRepository from '../../../db/repository/Feedback'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Creates a feedback',
    tags: ['feedback'],
    body: createFeedbackBodySchema,
    response: {
      200: createFeedbackPayloadSchema,
      404: { $ref: 'HttpError' },
    },
  }

  fastify.post(
    '',
    { schema, config: { isPermissionNeeded: true, name: 'feedbackCreate' } },
    async (request) => {
      const feedbackRepository = new FeedbackRepository(fastify.db)
      const result = await feedbackRepository.create({
        ip: request.ip,
        feedback: request.body.feedback,
        username: request.body.username,
        createdAt: new Date(),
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

import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import {
  handleFeedbackBodySchema,
  handleFeedbackParamsSchema,
  handleFeedbackPayloadSchema,
} from '@repo/shared/src/api/admin/feedback/handleFeedback.schema'
import FeedbackRepository from '../../../db/repository/Feedback'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Marks a feedback as handled or opens it again',
    tags: ['feedback'],
    params: handleFeedbackParamsSchema,
    body: handleFeedbackBodySchema,
    response: {
      200: handleFeedbackPayloadSchema,
      404: { $ref: 'HttpError' },
    },
  }

  fastify.put(
    '/:id/handled',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'feedbackHandle',
        liveUpdateTopics: [LiveUpdateTopic.FEEDBACK],
      },
    },
    async (request) => {
      const feedbackRepository = new FeedbackRepository(fastify.db)
      const updated = await feedbackRepository.update(request.params.id, {
        handledAt: request.body.isHandled ? new Date() : null,
      })
      if (!updated) {
        throw fastify.customErrors.notFound({ origin: 'feedbackHandle' })
      }
      return {
        id: updated.id,
        handledAt: updated.handledAt?.toISOString() ?? null,
      }
    },
  )
}

export default routes

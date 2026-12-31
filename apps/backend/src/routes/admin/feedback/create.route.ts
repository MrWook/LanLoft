import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import {
  createFeedbackBodySchema,
  createFeedbackPayloadSchema,
} from '@repo/shared/src/api/admin/feedback/createFeedback.schema'
import FeedbackRepository from '../../../db/repository/Feedback'
import findRequestUser from '../../../fastify/plugins/authenticate/findRequestUser'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Creates a feedback',
    tags: ['feedback'],
    body: createFeedbackBodySchema,
    response: {
      200: createFeedbackPayloadSchema,
      404: { $ref: 'HttpError' },
      429: { $ref: 'HttpError' },
    },
  }

  // Attendees send feedback without an account, the nickname is optional and the IP is stored with it. A logged in
  // sender's id is stored as well
  fastify.post(
    '',
    {
      schema,
      config: {
        isPermissionNeeded: false,
        name: 'feedbackCreate',
        liveUpdateTopics: [LiveUpdateTopic.FEEDBACK],
        // Every feedback makes the open feedback pages refetch the list, so one visitor can't flood them. It counts per IP,
        // which the whole venue shares, so it leaves room for several attendees at once
        rateLimit: { max: 30, timeWindow: '1 minute' },
      },
    },
    async (request) => {
      const feedbackRepository = new FeedbackRepository(fastify.db)
      // the sender of a logged in attendee, so that deleting the account finds the feedback
      const user = await findRequestUser(fastify.db, request)
      const result = await feedbackRepository.create({
        ip: request.ip,
        feedback: request.body.feedback,
        username: request.body.username,
        userId: user?.userId ?? null,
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

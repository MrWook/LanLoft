import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import {
  FEEDBACK_SCALES,
  createFeedbackBodySchema,
  createFeedbackPayloadSchema,
} from '@repo/shared/src/api/admin/feedback/createFeedback.schema'
import FeedbackRepository from '../../../db/repository/Feedback'
import { toRatings } from '../../../services/feedback/feedbackRatings'
import findRequestUser from '../../../fastify/plugins/authenticate/findRequestUser'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Creates a feedback',
    tags: ['feedback'],
    body: createFeedbackBodySchema,
    response: {
      200: createFeedbackPayloadSchema,
      400: { $ref: 'HttpError' },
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
      // A whitespace-only text counts as no text, so it is stored as null when a rating comes with it
      const trimmed = request.body.feedback?.trim()
      const text = trimmed === undefined || trimmed === '' ? null : trimmed
      const ratings = request.body.ratings ?? {}
      const isRated = FEEDBACK_SCALES.some(
        (scale) => ratings[scale] !== undefined,
      )
      if (text === null && !isRated) {
        throw fastify.customErrors.feedbackEmpty({ origin: 'feedbackCreate' })
      }
      const feedbackRepository = new FeedbackRepository(fastify.db)
      // the sender of a logged in attendee, so that deleting the account finds the feedback
      const user = await findRequestUser(fastify.db, request)
      const result = await feedbackRepository.create({
        ip: request.ip,
        feedback: text,
        ratingFood: ratings.food ?? null,
        ratingNetwork: ratings.network ?? null,
        ratingOrganisation: ratings.organisation ?? null,
        ratingOverall: ratings.overall ?? null,
        username: request.body.username,
        userId: user?.userId ?? null,
        createdAt: new Date(),
      })
      return {
        id: result.id,
        ip: result.ip,
        username: result.username,
        feedback: result.feedback,
        ratings: toRatings(result),
        createdAt: result.createdAt.toISOString(),
      }
    },
  )
}

export default routes

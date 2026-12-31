import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import {
  endTakeoverParamsSchema,
  endTakeoverPayloadSchema,
} from '@repo/shared/src/api/admin/announcements/endTakeover.schema'
import AnnouncementsRepository from '../../../db/repository/Announcements'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'End the takeover of the big screen by an announcement now',
    tags: ['announcements'],
    params: endTakeoverParamsSchema,
    response: {
      200: endTakeoverPayloadSchema,
      404: { $ref: 'HttpError' },
    },
  }

  fastify.post(
    '/:id/end-takeover',
    {
      schema,
      config: {
        // whoever may write an announcement may take it off the screen
        isPermissionNeeded: true,
        name: 'announcementsCreate',
        liveUpdateTopics: [LiveUpdateTopic.ANNOUNCEMENTS],
      },
    },
    async (request) => {
      const announcementsRepository = new AnnouncementsRepository(fastify.db)

      const isEnded = await announcementsRepository.endTakeover(
        request.params.id,
        new Date(),
      )
      if (!isEnded) {
        throw fastify.customErrors.notFound({ origin: 'announcementsCreate' })
      }
    },
  )
}

export default routes

import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import {
  removeScheduledAnnouncementParamsSchema,
  removeScheduledAnnouncementPayloadSchema,
} from '@repo/shared/src/api/admin/announcements/scheduledAnnouncements.schema'
import ScheduledAnnouncementsRepository from '../../../../db/repository/ScheduledAnnouncements'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Remove an announcement that waits for its time',
    tags: ['announcements'],
    params: removeScheduledAnnouncementParamsSchema,
    response: {
      200: removeScheduledAnnouncementPayloadSchema,
      404: { $ref: 'HttpError' },
    },
  }

  fastify.delete(
    '/:id',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'announcementsScheduledDelete',
        liveUpdateTopics: [LiveUpdateTopic.ANNOUNCEMENTS],
      },
    },
    async (request) => {
      const isRemoved = await new ScheduledAnnouncementsRepository(
        fastify.db,
      ).remove(request.params.id)
      if (!isRemoved) {
        throw fastify.customErrors.notFound({
          origin: 'announcementsScheduledDelete',
        })
      }
    },
  )
}

export default routes

import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import {
  removeAnnouncementParamsSchema,
  removeAnnouncementPayloadSchema,
} from '@repo/shared/src/api/general/announcements/removeAnnouncement.schema'
import AnnouncementsRepository from '../../../db/repository/Announcements'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Remove announcement',
    tags: ['announcements'],
    params: removeAnnouncementParamsSchema,
    response: {
      200: removeAnnouncementPayloadSchema,
      404: { $ref: 'HttpError' },
    },
  }
  fastify.delete(
    '/:id',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'announcementsDelete',
        liveUpdateTopics: [LiveUpdateTopic.ANNOUNCEMENTS],
      },
    },
    async (request) => {
      const announcementsRepository = new AnnouncementsRepository(fastify.db)

      const isRemoved = await announcementsRepository.remove(request.params.id)
      if (!isRemoved) {
        throw fastify.customErrors.notFound({ origin: 'announcementsDelete' })
      }
    },
  )
}

export default routes

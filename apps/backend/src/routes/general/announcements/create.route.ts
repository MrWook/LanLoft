import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import {
  createAnnouncementBodySchema,
  createAnnouncementPayloadSchema,
} from '@repo/shared/src/api/general/announcements/createAnnouncement.schema'
import AnnouncementsRepository from '../../../db/repository/Announcements'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Create announcement',
    tags: ['announcements'],
    body: createAnnouncementBodySchema,
    response: {
      200: createAnnouncementPayloadSchema,
      400: { $ref: 'HttpError' },
      404: { $ref: 'HttpError' },
    },
  }

  fastify.post(
    '',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'announcementsCreate',
        liveUpdateTopics: [LiveUpdateTopic.ANNOUNCEMENTS],
      },
    },
    async (request) => {
      const announcementsRepository = new AnnouncementsRepository(fastify.db)

      const created = await announcementsRepository.create(
        { message: request.body.message.trim(), createdAt: new Date() },
        request.body.userIds ?? [],
      )
      if (!created) {
        throw fastify.customErrors.announcementRecipientNotFound({
          origin: 'announcementsCreate',
        })
      }
      return created
    },
  )
}

export default routes

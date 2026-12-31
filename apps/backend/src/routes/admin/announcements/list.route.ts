import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import {
  ADMIN_ANNOUNCEMENTS_LIMIT,
  listAdminAnnouncementsPayloadSchema,
} from '@repo/shared/src/api/admin/announcements/listAdminAnnouncements.schema'
import AnnouncementsRepository from '../../../db/repository/Announcements'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'List the newest announcements with their recipients',
    tags: ['announcements'],
    response: {
      200: listAdminAnnouncementsPayloadSchema,
      404: { $ref: 'HttpError' },
    },
  }

  fastify.get(
    '',
    {
      schema,
      config: { isPermissionNeeded: true, name: 'announcementsAdminList' },
    },
    async () => {
      const announcementsRepository = new AnnouncementsRepository(fastify.db)
      return await announcementsRepository.findNewestWithRecipients(
        ADMIN_ANNOUNCEMENTS_LIMIT,
      )
    },
  )
}

export default routes

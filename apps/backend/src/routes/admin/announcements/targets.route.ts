import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { announcementTargetOptionsPayloadSchema } from '@repo/shared/src/api/admin/announcements/scheduledAnnouncements.schema'
import ScheduledAnnouncementsRepository from '../../../db/repository/ScheduledAnnouncements'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'List the tournaments, permission groups and seating plans an announcement can be aimed at',
    tags: ['announcements'],
    response: {
      200: announcementTargetOptionsPayloadSchema,
      404: { $ref: 'HttpError' },
    },
  }

  fastify.get(
    '/targets',
    {
      schema,
      // the dialog of an announcement needs these without the permissions of the tournaments, groups and plans
      config: { isPermissionNeeded: true, name: 'announcementsCreate' },
    },
    async () => {
      return await new ScheduledAnnouncementsRepository(
        fastify.db,
      ).findTargetOptions()
    },
  )
}

export default routes

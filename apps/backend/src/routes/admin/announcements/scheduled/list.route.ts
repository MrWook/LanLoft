import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { listScheduledAnnouncementsPayloadSchema } from '@repo/shared/src/api/admin/announcements/scheduledAnnouncements.schema'
import ScheduledAnnouncementsRepository from '../../../../db/repository/ScheduledAnnouncements'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'List the announcements that wait for their time',
    tags: ['announcements'],
    response: {
      200: listScheduledAnnouncementsPayloadSchema,
      404: { $ref: 'HttpError' },
    },
  }

  fastify.get(
    '',
    {
      schema,
      // whoever may write an announcement may see what is waiting
      config: { isPermissionNeeded: true, name: 'announcementsCreate' },
    },
    async () => {
      return await new ScheduledAnnouncementsRepository(
        fastify.db,
      ).findPending()
    },
  )
}

export default routes

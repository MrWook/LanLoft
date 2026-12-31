import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import {
  sendScheduledAnnouncementParamsSchema,
  sendScheduledAnnouncementPayloadSchema,
} from '@repo/shared/src/api/admin/announcements/scheduledAnnouncements.schema'
import ScheduledAnnouncementsRepository from '../../../../db/repository/ScheduledAnnouncements'
import sendAnnouncement from '../../../../services/announcements/sendAnnouncement'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Send an announcement that waits for its time now',
    tags: ['announcements'],
    params: sendScheduledAnnouncementParamsSchema,
    response: {
      200: sendScheduledAnnouncementPayloadSchema,
      404: { $ref: 'HttpError' },
      500: { $ref: 'HttpError' },
    },
  }

  fastify.post(
    '/:id/send',
    {
      schema,
      config: {
        // moving the time to now is an edit of the entry
        isPermissionNeeded: true,
        name: 'announcementsScheduledEdit',
        liveUpdateTopics: [LiveUpdateTopic.ANNOUNCEMENTS],
      },
    },
    async (request) => {
      const scheduled = new ScheduledAnnouncementsRepository(fastify.db)
      const entry = await scheduled.findById(request.params.id)
      if (!entry) {
        throw fastify.customErrors.notFound({
          origin: 'announcementsScheduledEdit',
        })
      }

      // The path of the scheduler, which deletes the entry with the announcement it stores, so a run of the scheduler
      // at the same moment sends it once.
      const { outcome, id } = await sendAnnouncement(
        {
          notifier: fastify.notifier,
          scheduled,
          publish: () => {
            // the route publishes its topic once it answered
          },
          log: fastify.log,
        },
        {
          message: entry.message,
          targets: entry.targets,
          scheduledId: entry.id,
        },
      )
      if (outcome === 'failed') {
        throw fastify.customErrors.serverError({
          origin: 'announcementsScheduledEdit',
        })
      }
      return { id }
    },
  )
}

export default routes

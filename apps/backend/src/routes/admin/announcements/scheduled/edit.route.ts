import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import {
  editScheduledAnnouncementBodySchema,
  editScheduledAnnouncementParamsSchema,
  editScheduledAnnouncementPayloadSchema,
} from '@repo/shared/src/api/admin/announcements/scheduledAnnouncements.schema'
import ScheduledAnnouncementsRepository from '../../../../db/repository/ScheduledAnnouncements'
import collectTargets from '../../../../services/announcements/collectTargets'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'Change the message, the time or the targets of an announcement that waits for its time',
    tags: ['announcements'],
    params: editScheduledAnnouncementParamsSchema,
    body: editScheduledAnnouncementBodySchema,
    response: {
      200: editScheduledAnnouncementPayloadSchema,
      400: { $ref: 'HttpError' },
      404: { $ref: 'HttpError' },
    },
  }

  fastify.put(
    '/:id',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'announcementsScheduledEdit',
        liveUpdateTopics: [LiveUpdateTopic.ANNOUNCEMENTS],
      },
    },
    async (request) => {
      const scheduled = new ScheduledAnnouncementsRepository(fastify.db)
      const { userIds, targets, sendAt, takeoverSeconds } = request.body
      const targetList = collectTargets(userIds, targets)

      if (takeoverSeconds !== undefined && targetList.length > 0) {
        throw fastify.customErrors.announcementTakeoverTargeted({
          origin: 'announcementsScheduledEdit',
        })
      }

      // Like a new one, an edit never aims at a target that does not exist.
      if (targetList.length > 0) {
        const missing = await scheduled.findMissingTargets(targetList)
        if (missing.length > 0) {
          throw fastify.customErrors.announcementRecipientNotFound({
            origin: 'announcementsScheduledEdit',
          })
        }
      }

      const isUpdated = await scheduled.update(
        request.params.id,
        {
          message: request.body.message.trim(),
          sendAt: new Date(sendAt),
          takeoverSeconds: takeoverSeconds ?? null,
        },
        targetList,
      )
      if (!isUpdated) {
        throw fastify.customErrors.notFound({
          origin: 'announcementsScheduledEdit',
        })
      }
    },
  )
}

export default routes

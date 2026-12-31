import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import {
  editScheduledAnnouncementBodySchema,
  editScheduledAnnouncementParamsSchema,
  editScheduledAnnouncementPayloadSchema,
} from '@repo/shared/src/api/admin/announcements/scheduledAnnouncements.schema'
import ScheduledAnnouncementsRepository from '../../../../db/repository/ScheduledAnnouncements'
import SettingsRepository from '../../../../db/repository/Settings'
import collectTargets from '../../../../services/announcements/collectTargets'
import readRepeat from '../../../../services/announcements/readRepeat'
import { ANNOUNCEMENT_LATE_GRACE_MS } from '../../../../helper/AnnouncementScheduler'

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
      422: { $ref: 'HttpError' },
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
      const sendTime = new Date(sendAt)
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

      const repeat = await readRepeat(
        new SettingsRepository(fastify.db),
        {
          sendAt: sendTime,
          repeatEveryHours: request.body.repeatEveryHours,
          repeatUntil: request.body.repeatUntil,
        },
        {
          invalid: () =>
            fastify.customErrors.paramsInvalid({
              origin: 'announcementsScheduledEdit',
            }),
          noEnd: () =>
            fastify.customErrors.scheduledAnnouncementNoEnd({
              origin: 'announcementsScheduledEdit',
            }),
        },
      )

      // The scheduler skips a one-off entry that is due longer ago than its grace and deletes it, so a save of such a
      // time would lose the entry within a minute without a send. A repeating one only moves on to its next time.
      if (
        repeat === null &&
        sendTime.getTime() < Date.now() - ANNOUNCEMENT_LATE_GRACE_MS
      ) {
        throw fastify.customErrors.scheduledAnnouncementTooLate({
          origin: 'announcementsScheduledEdit',
        })
      }

      const isUpdated = await scheduled.update(
        request.params.id,
        {
          message: request.body.message.trim(),
          sendAt: sendTime,
          takeoverSeconds: takeoverSeconds ?? null,
          repeatEveryHours: repeat?.repeatEveryHours ?? null,
          repeatUntil: repeat?.repeatUntil ?? null,
          // the time set now is the new anchor of the repeats, also of a repeat that had drifted an hour
          repeatAnchorAt: repeat ? sendTime : null,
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

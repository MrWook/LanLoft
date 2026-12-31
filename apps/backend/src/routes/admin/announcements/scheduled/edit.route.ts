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
import checkRepeat from '../../../../services/announcements/checkRepeat'
import { findPartySchedule } from '../../../../services/announcements/nextScheduledSend'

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

      // The party's end is only read when the repeat has no end of its own.
      const needsPartyEnd =
        request.body.repeatEveryHours !== undefined &&
        request.body.repeatUntil === undefined
      const partyEnd = needsPartyEnd
        ? (await findPartySchedule(new SettingsRepository(fastify.db))).partyEnd
        : null
      const repeat = checkRepeat(
        {
          sendAt: sendTime,
          repeatEveryHours: request.body.repeatEveryHours,
          repeatUntil: request.body.repeatUntil,
        },
        partyEnd,
      )
      if (repeat.status === 'invalid') {
        throw fastify.customErrors.paramsInvalid({
          origin: 'announcementsScheduledEdit',
        })
      }
      if (repeat.status === 'noEnd') {
        throw fastify.customErrors.scheduledAnnouncementNoEnd({
          origin: 'announcementsScheduledEdit',
        })
      }

      const isUpdated = await scheduled.update(
        request.params.id,
        {
          message: request.body.message.trim(),
          sendAt: sendTime,
          takeoverSeconds: takeoverSeconds ?? null,
          repeatEveryHours:
            repeat.status === 'ok' ? repeat.repeatEveryHours : null,
          repeatUntil: repeat.status === 'ok' ? repeat.repeatUntil : null,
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

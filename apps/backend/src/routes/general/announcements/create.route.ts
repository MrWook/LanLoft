import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import {
  createAnnouncementBodySchema,
  createAnnouncementPayloadSchema,
} from '@repo/shared/src/api/general/announcements/createAnnouncement.schema'
import SettingsRepository from '../../../db/repository/Settings'
import ScheduledAnnouncementsRepository from '../../../db/repository/ScheduledAnnouncements'
import postAnnouncementToChat from '../../../services/announcements/postAnnouncementToChat'
import announcementWebhooks from '../../../services/webhooks/announcementWebhooks'
import sendAnnouncement from '../../../services/announcements/sendAnnouncement'
import collectTargets from '../../../services/announcements/collectTargets'
import readRepeat from '../../../services/announcements/readRepeat'
import requireRequestUser from '../../gaming/tournaments/helper/requireRequestUser'

const MINUTE_MS = 60_000

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Create announcement, now or at a later time',
    tags: ['announcements'],
    body: createAnnouncementBodySchema,
    response: {
      200: createAnnouncementPayloadSchema,
      400: { $ref: 'HttpError' },
      401: { $ref: 'HttpError' },
      404: { $ref: 'HttpError' },
      422: { $ref: 'HttpError' },
      500: { $ref: 'HttpError' },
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
      const scheduled = new ScheduledAnnouncementsRepository(fastify.db)
      const settings = new SettingsRepository(fastify.db)
      const { userIds, sendAt, takeoverSeconds } = request.body
      const message = request.body.message.trim()

      const targetList = collectTargets(userIds, request.body.targets)

      // The big screen shows only public announcements, so a takeover with recipients would take it over for nobody.
      if (takeoverSeconds !== undefined && targetList.length > 0) {
        throw fastify.customErrors.announcementTakeoverTargeted({
          origin: 'announcementsCreate',
        })
      }

      // Both paths refuse a target that does not exist, so a typo in the dialog never becomes an announcement that
      // reaches nobody.
      if (targetList.length > 0) {
        const missing = await scheduled.findMissingTargets(targetList)
        if (missing.length > 0) {
          throw fastify.customErrors.announcementRecipientNotFound({
            origin: 'announcementsCreate',
          })
        }
      }

      const now = new Date()
      // A time within the current minute is not after it, as the scheduler only looks once a minute.
      const endOfMinute = new Date(
        Math.floor(now.getTime() / MINUTE_MS) * MINUTE_MS + MINUTE_MS,
      )
      if (sendAt !== undefined && new Date(sendAt) >= endOfMinute) {
        const user = requireRequestUser(fastify, request, 'announcementsCreate')
        const sendTime = new Date(sendAt)
        const repeat = await readRepeat(
          settings,
          {
            sendAt: sendTime,
            repeatEveryHours: request.body.repeatEveryHours,
            repeatUntil: request.body.repeatUntil,
          },
          {
            invalid: () =>
              fastify.customErrors.paramsInvalid({
                origin: 'announcementsCreate',
              }),
            noEnd: () =>
              fastify.customErrors.scheduledAnnouncementNoEnd({
                origin: 'announcementsCreate',
              }),
          },
        )
        const created = await scheduled.create(
          {
            message,
            sendAt: sendTime,
            takeoverSeconds,
            ...(repeat === null
              ? {}
              : {
                  repeatEveryHours: repeat.repeatEveryHours,
                  repeatUntil: repeat.repeatUntil ?? undefined,
                  // the wall clock a daily repeat keeps, as `sendAt` moves with every send
                  repeatAnchorAt: sendTime,
                }),
            createdAt: now,
            createdBy: user.userId,
          },
          targetList,
        )
        return { id: null, scheduledId: created.id }
      }

      const { outcome, id } = await sendAnnouncement(
        {
          notifier: fastify.notifier,
          scheduled,
          settings,
          publish: (topics) => {
            fastify.liveUpdates.publish(topics)
          },
          log: fastify.log,
          postToChat: async (input) => {
            await postAnnouncementToChat(fastify, input)
          },
          ...announcementWebhooks(fastify),
        },
        {
          message,
          targets: targetList,
          takeoverSeconds,
          authorId: requireRequestUser(fastify, request, 'announcementsCreate')
            .userId,
        },
      )
      // A recipient deleted since the check is the client's to fix; a storage failure is ours.
      if (outcome === 'recipientGone') {
        throw fastify.customErrors.announcementRecipientNotFound({
          origin: 'announcementsCreate',
        })
      }
      if (outcome === 'failed') {
        throw fastify.customErrors.serverError({
          origin: 'announcementsCreate',
        })
      }
      // Targets without recipients are sent to nobody, which has no id.
      return { id, scheduledId: null }
    },
  )
}

export default routes

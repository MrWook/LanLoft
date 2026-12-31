import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import {
  createAnnouncementBodySchema,
  createAnnouncementPayloadSchema,
} from '@repo/shared/src/api/general/announcements/createAnnouncement.schema'
import {
  AnnouncementTargetKind,
  type AnnouncementTarget,
} from '@repo/shared/src/api/general/announcements/announcementTargets.schema'
import ScheduledAnnouncementsRepository from '../../../db/repository/ScheduledAnnouncements'
import sendAnnouncement from '../../../services/announcements/sendAnnouncement'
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
      const { userIds, sendAt } = request.body
      const message = request.body.message.trim()

      // The picked users are targets of the kind user, and a user named twice is one target.
      const targets = new Map<string, AnnouncementTarget>()
      for (const target of [
        ...(userIds ?? []).map((id) => ({
          kind: AnnouncementTargetKind.USER,
          id,
        })),
        ...(request.body.targets ?? []),
      ]) {
        targets.set(`${target.kind}:${target.id}`, target)
      }
      const targetList = [...targets.values()]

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
        const created = await scheduled.create(
          {
            message,
            sendAt: new Date(sendAt),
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
          publish: (topics) => {
            fastify.liveUpdates.publish(topics)
          },
          log: fastify.log,
        },
        { message, targets: targetList },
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

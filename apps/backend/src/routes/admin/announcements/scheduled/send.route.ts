import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import {
  sendScheduledAnnouncementBodySchema,
  sendScheduledAnnouncementParamsSchema,
  sendScheduledAnnouncementPayloadSchema,
} from '@repo/shared/src/api/admin/announcements/scheduledAnnouncements.schema'
import SettingsRepository from '../../../../db/repository/Settings'
import ScheduledAnnouncementsRepository, {
  type DueScheduledAnnouncement,
} from '../../../../db/repository/ScheduledAnnouncements'
import postAnnouncementToChat from '../../../../services/announcements/postAnnouncementToChat'
import announcementWebhooks from '../../../../services/webhooks/announcementWebhooks'
import sendAnnouncement from '../../../../services/announcements/sendAnnouncement'

const isSameTime = (first: Date | null, second: Date | null) =>
  first?.getTime() === second?.getTime()

const isMovedByScheduler = (
  before: DueScheduledAnnouncement,
  after: DueScheduledAnnouncement,
) => {
  if (!before.repeat || !after.repeat) {
    return false
  }
  return (
    !isSameTime(before.repeat.sendAt, after.repeat.sendAt) &&
    before.message === after.message &&
    before.takeoverSeconds === after.takeoverSeconds &&
    JSON.stringify(before.targets) === JSON.stringify(after.targets) &&
    before.repeat.everyHours === after.repeat.everyHours &&
    isSameTime(before.repeat.anchorAt, after.repeat.anchorAt) &&
    isSameTime(before.repeat.until, after.repeat.until)
  )
}

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Send an announcement that waits for its time now',
    tags: ['announcements'],
    params: sendScheduledAnnouncementParamsSchema,
    body: sendScheduledAnnouncementBodySchema,
    response: {
      200: sendScheduledAnnouncementPayloadSchema,
      404: { $ref: 'HttpError' },
      409: { $ref: 'HttpError' },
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
      const dependencies = {
        notifier: fastify.notifier,
        scheduled,
        settings: new SettingsRepository(fastify.db),
        publish: () => {
          // the route publishes its topic once it answered
        },
        log: fastify.log,
        postToChat: async (
          input: Parameters<typeof postAnnouncementToChat>[1],
        ) => {
          await postAnnouncementToChat(fastify, input)
        },
        ...announcementWebhooks(fastify),
      }
      const toSendable = (entry: DueScheduledAnnouncement) => ({
        message: entry.message,
        targets: entry.targets,
        scheduledId: entry.id,
        authorId: entry.createdBy,
        takeoverSeconds: entry.takeoverSeconds,
        repeat: entry.repeat,
      })
      const findEntry = async () => {
        const entry = await scheduled.findById(request.params.id)
        if (!entry) {
          throw fastify.customErrors.notFound({
            origin: 'announcementsScheduledEdit',
          })
        }
        return entry
      }

      // The path of the scheduler, which deletes the entry with the announcement it stores (a repeating one moves to
      // its next time after now), so a run of the scheduler at the same moment sends it once (see the retry below).
      const firstRead = await findEntry()
      // A repeating entry stays after its send and moves to its next time, so a second click (or a second admin) would
      // send the next slot as well. The request names the time the list showed, and only that slot is sent; the claim
      // passes the same time on to the locked row (see lockScheduledAnnouncement), so two requests that both read it
      // here still send once. A one-time entry is deleted by its send, so a second request finds nothing (404).
      if (
        firstRead.repeat &&
        firstRead.repeat.sendAt.getTime() !==
          new Date(request.body.sendAt).getTime()
      ) {
        throw fastify.customErrors.scheduledAnnouncementMoved({
          origin: 'announcementsScheduledEdit',
        })
      }
      let result = await sendAnnouncement(dependencies, toSendable(firstRead))
      // An entry that is still there after a send without an id was edited after the read above (the send leaves such
      // an entry alone), so it is read again and what is stored goes out. Once only: a second edit in between is left
      // to the scheduler, which sends the entry at its time. An entry that is gone was sent by a run of the scheduler.
      // A repeating entry is not gone after that run, it only moved to its next time, so one that differs from the
      // first read by nothing but its time is the scheduler's move and is not sent again. An edit of the time alone
      // looks the same and is left to the scheduler too, which is safe: the entry goes out at the time it now has.
      if (result.outcome === 'sent' && result.id === null) {
        const stillPending = await scheduled.findById(request.params.id)
        if (stillPending && !isMovedByScheduler(firstRead, stillPending)) {
          result = await sendAnnouncement(
            dependencies,
            toSendable(stillPending),
          )
        }
      }
      const { outcome, id } = result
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

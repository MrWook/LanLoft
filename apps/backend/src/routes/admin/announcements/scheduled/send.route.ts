import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import {
  sendScheduledAnnouncementParamsSchema,
  sendScheduledAnnouncementPayloadSchema,
} from '@repo/shared/src/api/admin/announcements/scheduledAnnouncements.schema'
import SettingsRepository from '../../../../db/repository/Settings'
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
      const dependencies = {
        notifier: fastify.notifier,
        scheduled,
        settings: new SettingsRepository(fastify.db),
        publish: () => {
          // the route publishes its topic once it answered
        },
        log: fastify.log,
      }
      const findEntry = async () => {
        const entry = await scheduled.findById(request.params.id)
        if (!entry) {
          throw fastify.customErrors.notFound({
            origin: 'announcementsScheduledEdit',
          })
        }
        return {
          message: entry.message,
          targets: entry.targets,
          scheduledId: entry.id,
          takeoverSeconds: entry.takeoverSeconds,
          repeat: entry.repeat,
        }
      }

      // The path of the scheduler, which deletes the entry with the announcement it stores (a repeating one moves to its
      // next time after now), so a run of the scheduler at the same moment sends it once.
      let result = await sendAnnouncement(dependencies, await findEntry())
      // An entry that is still there after a send without an id was edited after the read above (the send leaves such
      // an entry alone), so it is read again and what is stored goes out. Once only: a second edit in between is left
      // to the scheduler, which sends the entry at its time. An entry that is gone was sent by a run of the scheduler.
      if (result.outcome === 'sent' && result.id === null) {
        const stillPending = await scheduled.findById(request.params.id)
        if (stillPending) {
          result = await sendAnnouncement(dependencies, {
            message: stillPending.message,
            targets: stillPending.targets,
            scheduledId: stillPending.id,
            takeoverSeconds: stillPending.takeoverSeconds,
            repeat: stillPending.repeat,
          })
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

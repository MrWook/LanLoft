import type { FastifyPluginAsync } from 'fastify'
import fastifyPlugin from 'fastify-plugin'
import AnnouncementsRepository from '../../db/repository/Announcements'
import SettingsRepository from '../../db/repository/Settings'
import Notifier from '../../services/notifications/Notifier'

// Routes call `fastify.notifier.notify(...)` to tell users about something that concerns them. Needs the
// `db` and `liveUpdates` decorators, so it is registered after them.
const notificationsPlugin: FastifyPluginAsync = async (fastify) => {
  fastify.decorate(
    'notifier',
    new Notifier({
      announcements: new AnnouncementsRepository(fastify.db),
      settings: new SettingsRepository(fastify.db),
      publish: (topics) => {
        fastify.liveUpdates.publish(topics)
      },
      // The sender for Web Push is wired in once it exists.
      push: null,
      log: fastify.log,
    }),
  )
}

export default fastifyPlugin(notificationsPlugin)

import type { FastifyPluginAsync } from 'fastify'
import fastifyPlugin from 'fastify-plugin'
import { setVapidDetails } from 'web-push'
import AnnouncementsRepository from '../../db/repository/Announcements'
import PushSubscriptionsRepository from '../../db/repository/PushSubscriptions'
import SettingsRepository from '../../db/repository/Settings'
import Notifier from '../../services/notifications/Notifier'
import WebPushSender from '../../services/notifications/WebPushSender'
import getVapidConfig from '../../services/notifications/getVapidConfig'

// Routes call `fastify.notifier.notify(...)` to tell users about something that concerns them. Needs the
// `db` and `liveUpdates` decorators, so it is registered after them.
const notificationsPlugin: FastifyPluginAsync = async (fastify) => {
  const settings = new SettingsRepository(fastify.db)
  const vapid = getVapidConfig(fastify.config)
  if (vapid) {
    setVapidDetails(vapid.subject, vapid.publicKey, vapid.privateKey)
  }

  fastify.decorate(
    'notifier',
    new Notifier({
      announcements: new AnnouncementsRepository(fastify.db),
      settings,
      publish: (topics) => {
        fastify.liveUpdates.publish(topics)
      },
      push: vapid
        ? new WebPushSender({
            subscriptions: new PushSubscriptionsRepository(fastify.db),
            settings,
            log: fastify.log,
          })
        : null,
      log: fastify.log,
    }),
  )
}

export default fastifyPlugin(notificationsPlugin)

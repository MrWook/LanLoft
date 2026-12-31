import type { FastifyPluginAsync } from 'fastify'
import fastifyPlugin from 'fastify-plugin'
import { generateVAPIDKeys, setVapidDetails } from 'web-push'
import { UserStatus } from '@repo/shared/src/api/typeList.schema'
import AnnouncementsRepository from '../../db/repository/Announcements'
import NotificationPreferencesRepository from '../../db/repository/NotificationPreferences'
import ServerSecretsRepository from '../../db/repository/ServerSecrets'
import PushSubscriptionsRepository from '../../db/repository/PushSubscriptions'
import SettingsRepository from '../../db/repository/Settings'
import UsersRepository from '../../db/repository/Users'
import Notifier from '../../services/notifications/Notifier'
import WebPushSender from '../../services/notifications/WebPushSender'
import getVapidConfig, {
  type VapidConfig,
} from '../../services/notifications/getVapidConfig'

// Routes call `fastify.notifier.notify(...)` to tell users about something that concerns them. Needs the
// `db` and `liveUpdates` decorators, so it is registered after them. Also decorates `pushPublicKey`, the key the
// browsers subscribe with, which stays null only when the keys are invalid: a browser subscribed to a push that
// never comes would also suppress the notifications of its own tab.
const notificationsPlugin: FastifyPluginAsync = async (fastify) => {
  const settings = new SettingsRepository(fastify.db)
  const users = new UsersRepository(fastify.db)
  // One row holds the pair, so a start that dies halfway cannot leave half a pair behind.
  const storedKeys = await new ServerSecretsRepository(fastify.db).findOrCreate(
    'vapidKeys',
    () => JSON.stringify(generateVAPIDKeys()),
  )
  let vapid: VapidConfig | null
  try {
    // The row is parsed in here too, as a hand-edited backup could bring a broken one along.
    vapid = getVapidConfig(
      fastify.config,
      JSON.parse(storedKeys) as { publicKey: string; privateKey: string },
    )
    setVapidDetails(vapid.subject, vapid.publicKey, vapid.privateKey)
  } catch (error) {
    // a typo in the env keys must not keep the whole party app from starting, only the push goes without
    fastify.log.warn({ err: error }, 'The VAPID keys are invalid, push is off')
    vapid = null
  }

  fastify.decorate('pushPublicKey', vapid?.publicKey ?? null)
  fastify.decorate(
    'notifier',
    new Notifier({
      announcements: new AnnouncementsRepository(fastify.db),
      settings,
      preferences: new NotificationPreferencesRepository(fastify.db),
      activeUserIds: async () => {
        const active = await users.findByStatus(UserStatus.ACTIVE)
        return active.map(({ id }) => id)
      },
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

import type { FastifyBaseLogger } from 'fastify'
import { sendNotification, WebPushError } from 'web-push'
import type PushSubscriptionsRepository from '../../db/repository/PushSubscriptions'
import type SettingsRepository from '../../db/repository/Settings'
import type { PushSender } from './Notifier'

// A push service that doesn't answer must not keep the sender busy for the default of the library.
const PUSH_TIMEOUT_MS = 5000
// A notification that could not be delivered within an hour is stale, as the announcement shows it anyway.
const PUSH_TTL_SECONDS = 3600
// The answers of a push service for a subscription that is gone for good.
const GONE_STATUS_CODES = [404, 410]

interface WebPushSenderDependencies {
  subscriptions: Pick<
    PushSubscriptionsRepository,
    'findByUserIds' | 'removeByEndpoint'
  >
  settings: Pick<SettingsRepository, 'findValue'>
  log: FastifyBaseLogger
}

// `setVapidDetails` of web-push must have been called before the first send.
export default class WebPushSender implements PushSender {
  constructor(private readonly dependencies: WebPushSenderDependencies) {}

  async send(userIds: number[], text: string, path: string): Promise<void> {
    const { subscriptions, settings, log } = this.dependencies
    const rows = await subscriptions.findByUserIds(userIds)
    if (rows.length === 0) {
      return
    }
    const title = (await settings.findValue('name')) ?? 'LanLoft'
    const payload = JSON.stringify({ title, body: text, url: path })

    // One failing device must not keep the others from their notification, so none of the sends rejects.
    await Promise.all(
      rows.map(async (row) => {
        try {
          await sendNotification(
            {
              endpoint: row.endpoint,
              keys: { p256dh: row.p256dh, auth: row.auth },
            },
            payload,
            { TTL: PUSH_TTL_SECONDS, timeout: PUSH_TIMEOUT_MS },
          )
        } catch (error) {
          if (
            error instanceof WebPushError &&
            GONE_STATUS_CODES.includes(error.statusCode)
          ) {
            // A failing delete must not make the whole send reject, the row is found gone again on the next push.
            await subscriptions
              .removeByEndpoint(row.endpoint)
              .catch((removeError: unknown) => {
                log.warn(
                  { err: removeError },
                  'Removing a gone push subscription failed',
                )
              })
            return
          }
          log.warn({ err: error }, 'Sending a web push failed')
        }
      }),
    )
  }
}

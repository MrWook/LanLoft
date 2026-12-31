import type { FastifyBaseLogger } from 'fastify'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import type AnnouncementsRepository from '../../db/repository/Announcements'
import type SettingsRepository from '../../db/repository/Settings'
import {
  type NotificationKey,
  notificationPath,
  notificationText,
} from './messages'

export interface PushSender {
  // The path is the page of the app a click on the notification opens.
  send(userIds: number[], text: string, path: string): Promise<void>
}

interface NotifierDependencies {
  announcements: Pick<AnnouncementsRepository, 'create'>
  settings: Pick<SettingsRepository, 'findValue'>
  publish: (topics: LiveUpdateTopic[]) => void
  push: PushSender | null
  log: FastifyBaseLogger
  now?: () => Date
}

export default class Notifier {
  private readonly now: () => Date

  constructor(private readonly dependencies: NotifierDependencies) {
    this.now = dependencies.now ?? (() => new Date())
  }

  // A notification must never fail the request that caused it, so every error is only logged. Resolves false when
  // the notification could not be stored, for a caller that tries again later; a push that fails does not count.
  async notify(
    userIds: (number | null)[],
    key: NotificationKey,
    params: Record<string, string | number> = {},
    exceptUserId?: number,
  ): Promise<boolean> {
    try {
      const recipients = [...new Set(userIds)].filter(
        (id): id is number => id !== null && id !== exceptUserId,
      )
      if (recipients.length === 0) {
        return true
      }

      const { announcements, settings, publish, push, log } = this.dependencies
      const language = (await settings.findValue('language')) ?? 'en'
      const text = notificationText(language, key, params)
      const created = await announcements.create(
        { message: text, createdAt: this.now() },
        recipients,
      )
      // The recipients were deleted in the meantime, so there is nothing to show or push.
      if (!created) {
        return true
      }
      publish([LiveUpdateTopic.ANNOUNCEMENTS])

      // Not awaited: a slow push service must not hold up the response of the route.
      // Wrapped in a promise, so a sender that throws right away fails as a push, not as the announcement.
      void new Promise<void>((resolve) => {
        resolve(push?.send(recipients, text, notificationPath(key, params)))
      }).catch((error: unknown) => {
        log.warn({ err: error }, 'Sending the push notification failed')
      })
      return true
    } catch (error) {
      this.dependencies.log.error(
        { err: error },
        'Creating the notification failed',
      )
      return false
    }
  }
}

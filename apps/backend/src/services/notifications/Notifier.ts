import type { FastifyBaseLogger } from 'fastify'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import {
  NOTIFICATION_AREAS,
  NotificationArea,
} from '@repo/shared/src/api/notificationAreas'
import type AnnouncementsRepository from '../../db/repository/Announcements'
import type NotificationPreferencesRepository from '../../db/repository/NotificationPreferences'
import type SettingsRepository from '../../db/repository/Settings'
import { DEFAULT_TIME_ZONE } from '../../db/repository/Settings'
import {
  type NotificationKey,
  notificationPath,
  notificationText,
} from './messages'
import { isQuietForUser } from './quietHours'

export interface AnnouncementResult {
  outcome: 'sent' | 'nobody' | 'recipientGone' | 'failed'
  id: number | null
}

export interface PushSender {
  // The path is the page of the app a click on the notification opens.
  send(userIds: number[], text: string, path: string): Promise<void>
}

interface NotifierDependencies {
  announcements: Pick<AnnouncementsRepository, 'create'>
  settings: Pick<SettingsRepository, 'findValue'>
  preferences: Pick<NotificationPreferencesRepository, 'findByUserIds'>
  // The ids of the active users, whom a public announcement is pushed to.
  activeUserIds: () => Promise<number[]>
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

      const { settings } = this.dependencies
      const language = (await settings.findValue('language')) ?? 'en'
      const text = notificationText(language, key, params)
      await this.deliver(
        text,
        NOTIFICATION_AREAS[key],
        notificationPath(key, params),
        recipients,
        recipients,
      )
      return true
    } catch (error) {
      this.dependencies.log.error(
        { err: error },
        'Creating the notification failed',
      )
      return false
    }
  }

  // An announcement of the orga: for the given users only, or for everybody when `userIds` is null, which pushes the
  // active users. An empty list is nobody and never becomes public. Resolves false when it could not be stored, so
  // the caller tries again later; never rejects. A `scheduledId` names the pending entry this announcement comes
  // from, which `create` deletes with it: nothing stored then means another run sent it or a recipient is gone, and
  // the entry that is left tells which, so that is no failure.
  async announce(
    message: string,
    userIds: number[] | null,
    scheduledId?: number,
  ): Promise<boolean> {
    const { outcome } = await this.announceWithId(message, userIds, scheduledId)
    return outcome === 'sent' || outcome === 'nobody'
  }

  // Like `announce`, and tells what became of it and the id of the announcement it created, null when it created none:
  // `nobody` when there was nobody to send to, `recipientGone` when a recipient was deleted in the meantime, `failed`
  // when storing went wrong. A scheduled entry another run sent counts as `sent`, as there is nothing left to do.
  async announceWithId(
    message: string,
    userIds: number[] | null,
    scheduledId?: number,
  ): Promise<AnnouncementResult> {
    try {
      const targets = userIds === null ? [] : [...new Set(userIds)]
      if (userIds !== null && targets.length === 0) {
        return { outcome: 'nobody', id: null }
      }

      const pushUserIds =
        userIds === null ? await this.dependencies.activeUserIds() : targets
      return await this.deliver(
        message,
        NotificationArea.ANNOUNCEMENTS,
        '/',
        pushUserIds,
        targets,
        scheduledId,
      )
    } catch (error) {
      this.dependencies.log.error(
        { err: error },
        'Creating the announcement failed',
      )
      return { outcome: 'failed', id: null }
    }
  }

  // Stores the announcement for the `stored` users, or for everybody when that is empty, and pushes the `audience`
  // except those it is silent for. The outcome is `recipientGone` when nothing was stored because a recipient is gone.
  private async deliver(
    text: string,
    area: NotificationArea,
    path: string,
    audience: number[],
    stored: number[],
    scheduledId?: number,
  ): Promise<AnnouncementResult> {
    const { announcements, publish, push, log } = this.dependencies
    const silentUserIds = await this.findSilentUserIds(audience, area)
    const created = await announcements.create(
      { message: text, createdAt: this.now() },
      stored,
      stored.filter((id) => silentUserIds.includes(id)),
      // no trailing undefined, so a call without a scheduled entry stays what it was
      ...(scheduledId === undefined ? [] : [scheduledId]),
    )
    // The recipients were deleted in the meantime, or another run sent the scheduled one, so there is nothing to
    // show or push.
    if (!created) {
      return {
        outcome: scheduledId === undefined ? 'recipientGone' : 'sent',
        id: null,
      }
    }
    publish([LiveUpdateTopic.ANNOUNCEMENTS])

    // A silent notification is stored and shown, but must not wake anybody, so only the loud ones get a push.
    const loudUserIds = audience.filter((id) => !silentUserIds.includes(id))
    if (loudUserIds.length === 0) {
      return { outcome: 'sent', id: created.id }
    }

    // Not awaited: a slow push service must not hold up the response of the route.
    // Wrapped in a promise, so a sender that throws right away fails as a push, not as the announcement.
    void new Promise<void>((resolve) => {
      resolve(push?.send(loudUserIds, text, path))
    }).catch((error: unknown) => {
      log.warn({ err: error }, 'Sending the push notification failed')
    })
    return { outcome: 'sent', id: created.id }
  }

  // A recipient is silent when they muted the area of the notification or it is night for them; the night counts for
  // every notification, MATCH_READY and ORDER_READY included.
  private async findSilentUserIds(
    recipients: number[],
    area: NotificationArea,
  ): Promise<number[]> {
    const { settings, preferences } = this.dependencies
    const timeZone = (await settings.findValue('timeZone')) ?? DEFAULT_TIME_ZONE
    const defaults = {
      start: await settings.findValue('quietHoursStart'),
      end: await settings.findValue('quietHoursEnd'),
    }
    const byUser = await preferences.findByUserIds(recipients)
    const now = this.now()
    return recipients.filter((id) => {
      // A recipient that is gone from the table by now has nothing muted and follows the defaults.
      const user = byUser.get(id)
      return (
        (user?.mutedAreas.includes(area) ?? false) ||
        isQuietForUser(now, user, defaults, timeZone)
      )
    })
  }
}

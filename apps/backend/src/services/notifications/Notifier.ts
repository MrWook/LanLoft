import type { FastifyBaseLogger } from 'fastify'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import {
  NOTIFICATION_AREAS,
  NotificationArea,
} from '@repo/shared/src/api/notificationAreas'
import type AnnouncementsRepository from '../../db/repository/Announcements'
import type { ScheduledAnnouncementClaim } from '../../db/repository/lockScheduledAnnouncement'
import type NotificationPreferencesRepository from '../../db/repository/NotificationPreferences'
import type SettingsRepository from '../../db/repository/Settings'
import { DEFAULT_TIME_ZONE } from '../../db/repository/Settings'
import { NotificationKey, notificationPath, notificationText } from './messages'
import { isDoNotDisturbAt, isQuietForUser } from './quietHours'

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

const PUSH_TEXT_LIMIT = 100

// These go out loud in the quiet hours too, as they are about something that is due now; a muted area still silences
// them.
const QUIET_HOURS_EXEMPT_KEYS: ReadonlySet<NotificationKey> = new Set([
  NotificationKey.DUTY_SHIFT_REMINDER,
  NotificationKey.DUTY_SHIFT_UNHELD,
])

// At most 100 characters including the ellipsis, counted by code points so an emoji is never split.
function cutPushText(text: string): string {
  const characters = Array.from(text)
  if (characters.length <= PUSH_TEXT_LIMIT) {
    return text
  }
  return `${characters.slice(0, PUSH_TEXT_LIMIT - 1).join('')}…`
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
        { isQuietHoursExempt: QUIET_HOURS_EXEMPT_KEYS.has(key) },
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

  // Pushes a chat message or a mention to the users, except those who muted chat or are in their quiet hours. The
  // message itself is the record, so nothing is stored as an announcement and no topic is published. Resolves when the
  // push is done and never rejects; a failure is only logged, as it must not fail the sending of the message.
  async pushChat(
    userIds: readonly number[],
    key: NotificationKey.CHAT_MESSAGE | NotificationKey.CHAT_MENTION,
    params: {
      author: string
      conversation: string
      text: string
      conversationId: number
    },
  ): Promise<void> {
    try {
      const audience = [...new Set(userIds)]
      if (audience.length === 0) {
        return
      }

      const silentUserIds = await this.findSilentUserIds(
        audience,
        NOTIFICATION_AREAS[key],
      )
      const loudUserIds = audience.filter((id) => !silentUserIds.includes(id))
      if (loudUserIds.length === 0) {
        return
      }

      const { settings } = this.dependencies
      const language = (await settings.findValue('language')) ?? 'en'
      const textParams = { ...params, text: cutPushText(params.text) }
      await this.sendPush(
        loudUserIds,
        notificationText(language, key, textParams),
        notificationPath(key, textParams),
      )
    } catch (error) {
      this.dependencies.log.error(
        { err: error },
        'Pushing the chat message failed',
      )
    }
  }

  // An announcement of the orga: for the given users only, or for everybody when `userIds` is null, which pushes the
  // active users. An empty list is nobody and never becomes public. Tells what became of it and the id of the
  // announcement it created, null when it created none: `nobody` when there was nobody to send to, `recipientGone`
  // when a recipient was deleted in the meantime, `failed` when storing went wrong, so the caller tries again later;
  // never rejects. A `scheduled` claim is the pending entry this announcement comes from, as the caller read it, which
  // `create` deletes with it: nothing stored then means another run sent it, it was edited meanwhile or a recipient is
  // gone, and the entry that is left is sent at its time, so that counts as `sent`, as there is nothing left to do.
  async announceWithId(
    message: string,
    userIds: number[] | null,
    scheduled?: ScheduledAnnouncementClaim,
    takeoverSeconds?: number | null,
  ): Promise<AnnouncementResult> {
    try {
      const targets = userIds === null ? [] : [...new Set(userIds)]
      if (userIds !== null && targets.length === 0) {
        return { outcome: 'nobody', id: null }
      }

      const pushUserIds = await (userIds === null
        ? this.dependencies.activeUserIds()
        : targets)
      return await this.deliver(
        message,
        NotificationArea.ANNOUNCEMENTS,
        '/',
        pushUserIds,
        targets,
        {
          scheduled,
          // only a public announcement takes the big screen over, whatever the caller asks
          takeoverSeconds: userIds === null ? takeoverSeconds : undefined,
        },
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
  // Pushes the users and only logs a failure. Wrapped in a promise, so a sender that throws right away fails as a push,
  // not as whatever called it.
  private async sendPush(
    userIds: number[],
    text: string,
    path: string,
  ): Promise<void> {
    const { push, log } = this.dependencies
    try {
      await new Promise<void>((resolve) => {
        resolve(push?.send(userIds, text, path))
      })
    } catch (error) {
      log.warn({ err: error }, 'Sending the push notification failed')
    }
  }

  private async deliver(
    text: string,
    area: NotificationArea,
    path: string,
    audience: number[],
    stored: number[],
    {
      scheduled,
      takeoverSeconds,
      isQuietHoursExempt = false,
    }: {
      scheduled?: ScheduledAnnouncementClaim
      takeoverSeconds?: number | null
      isQuietHoursExempt?: boolean
    } = {},
  ): Promise<AnnouncementResult> {
    const { announcements, publish } = this.dependencies
    const silentUserIds = await this.findSilentUserIds(
      audience,
      area,
      isQuietHoursExempt,
    )
    const createdAt = this.now()
    const created = await announcements.create(
      {
        message: text,
        createdAt,
        ...(takeoverSeconds
          ? {
              takeoverUntil: new Date(
                createdAt.getTime() + takeoverSeconds * 1000,
              ),
            }
          : {}),
      },
      stored,
      stored.filter((id) => silentUserIds.includes(id)),
      // no trailing undefined, so a call without a scheduled entry stays what it was
      ...(scheduled === undefined ? [] : [scheduled]),
    )
    // The recipients were deleted in the meantime, or another run sent the scheduled one, so there is nothing to
    // show or push.
    if (!created) {
      return {
        outcome: scheduled === undefined ? 'recipientGone' : 'sent',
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
    void this.sendPush(loudUserIds, text, path)
    return { outcome: 'sent', id: created.id }
  }

  // A recipient is silent when they muted the area of the notification, it is night for them or they set do not
  // disturb; the night and do not disturb count for every notification, MATCH_READY and ORDER_READY included, except
  // the keys that break through them.
  private async findSilentUserIds(
    recipients: number[],
    area: NotificationArea,
    isQuietHoursExempt = false,
  ): Promise<number[]> {
    const { settings, preferences } = this.dependencies
    const timeZone = (await settings.findValue('timeZone')) ?? DEFAULT_TIME_ZONE
    const start = await settings.findValue('quietHoursStart')
    const end = await settings.findValue('quietHoursEnd')
    const defaults = { start, end }
    const byUser = await preferences.findByUserIds(recipients)
    const now = this.now()
    return recipients.filter((id) => {
      // A recipient that is gone from the table by now has nothing muted and follows the defaults.
      const user = byUser.get(id)
      return (
        (user?.mutedAreas.includes(area) ?? false) ||
        (!isQuietHoursExempt &&
          (isQuietForUser(now, user, defaults, timeZone) ||
            isDoNotDisturbAt(now, user)))
      )
    })
  }
}

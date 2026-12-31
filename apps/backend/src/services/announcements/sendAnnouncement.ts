import type { FastifyBaseLogger } from 'fastify'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import type { AnnouncementTarget } from '@repo/shared/src/api/general/announcements/announcementTargets.schema'
import { WebhookEventKind } from '@repo/shared/src/api/admin/settings/webhooks.schema'
import type ScheduledAnnouncementsRepository from '../../db/repository/ScheduledAnnouncements'
import type SettingsRepository from '../../db/repository/Settings'
import type Notifier from '../notifications/Notifier'
import type { AnnouncementResult } from '../notifications/Notifier'
import type { WebhookEvent } from '../webhooks/formatPayload'
import nextScheduledSend, {
  findPartySchedule,
  type RepeatingEntry,
} from './nextScheduledSend'

interface SendAnnouncementDependencies {
  notifier: Pick<Notifier, 'announceWithId'>
  scheduled: Pick<
    ScheduledAnnouncementsRepository,
    'resolveRecipients' | 'settleUnchanged'
  >
  // read for the next time of a repeating entry
  settings: Pick<SettingsRepository, 'findAll'>
  publish: (topics: LiveUpdateTopic[]) => void
  log: Pick<FastifyBaseLogger, 'warn'>
  // never rejects, see postAnnouncementToChat
  postToChat: (input: {
    authorId: number | null
    message: string
  }) => Promise<void>
  // stores one delivery per webhook that receives the event, resolves how many; none for an author who is simulated
  enqueueWebhooks: (
    event: WebhookEvent,
    authorId: number | null,
  ) => Promise<number>
  // lets the sender take the deliveries just stored
  wakeWebhooks: () => void
}

// The announcement is stored by then, so a delivery that can't be stored is only logged: the webhooks miss it, while
// the attendees have it.
const enqueueToWebhooks = async (
  {
    enqueueWebhooks,
    wakeWebhooks,
    log,
  }: Pick<
    SendAnnouncementDependencies,
    'enqueueWebhooks' | 'wakeWebhooks' | 'log'
  >,
  message: string,
  authorId: number | null,
): Promise<void> => {
  try {
    const count = await enqueueWebhooks(
      {
        kind: WebhookEventKind.ANNOUNCEMENT,
        text: message,
        sentAt: new Date(),
      },
      authorId,
    )
    if (count > 0) {
      wakeWebhooks()
    }
  } catch (error) {
    log.warn(
      { err: error },
      'The announcement could not be stored for the webhooks, they miss it',
    )
  }
}

// The one path of an announcement to its recipients, for the route of an immediate one and for the scheduler. The
// recipients are resolved now, so a seat that changed since the entry was written counts. The outcome is `failed`
// when the announcement could not be stored and `recipientGone` when a recipient was deleted meanwhile, both for a
// caller that tries again later. An entry that was edited or moved into the future since the caller read it is not
// sent: `create` locks it and compares, and what is stored goes out at the next run (outcome `sent`, no id).
// A repeating entry (`repeat`) is moved to its next time after the run instead of deleted, and the previous
// announcement of its series is replaced. It is `nobody` when the targets have no recipients, which is not an error.
// An announcement to everyone that was stored (outcome `sent` with an id) is also posted into the announcement room of
// the chat, as `authorId`, after the announcement is committed, so a failed post changes no outcome. It goes to the
// webhooks as well, never a targeted one, as that is private to its recipients.
export default async function sendAnnouncement(
  {
    notifier,
    scheduled,
    settings,
    publish,
    log,
    postToChat,
    enqueueWebhooks,
    wakeWebhooks,
  }: SendAnnouncementDependencies,
  entry: {
    message: string
    targets: AnnouncementTarget[]
    // the user who wrote the announcement, null when they are gone
    authorId: number | null
    scheduledId?: number
    // how long it takes over the big screen, only for a public one
    takeoverSeconds?: number | null
    // the time the scheduler ran at: an entry that is no longer due by then is left alone
    dueBy?: Date
    // the repeat of the entry as it was read, null or left out for one that is sent once
    repeat?: RepeatingEntry | null
  },
): Promise<AnnouncementResult> {
  const {
    message,
    targets,
    authorId,
    scheduledId,
    dueBy,
    takeoverSeconds,
    repeat,
  } = entry
  let nextSendAt: Date | null = null
  if (scheduledId !== undefined && repeat) {
    const schedule = await findPartySchedule(settings)
    nextSendAt = nextScheduledSend(repeat, schedule, dueBy ?? new Date())
  }
  const scheduledEntry =
    scheduledId === undefined
      ? undefined
      : {
          id: scheduledId,
          message,
          targets,
          takeoverSeconds: takeoverSeconds ?? null,
          dueBy,
          ...(repeat
            ? {
                repeat: { ...repeat, nextSendAt },
              }
            : {}),
        }
  if (targets.length === 0) {
    const result = await notifier.announceWithId(
      message,
      null,
      scheduledEntry,
      takeoverSeconds,
    )
    if (result.outcome === 'sent' && result.id !== null) {
      await enqueueToWebhooks(
        { enqueueWebhooks, wakeWebhooks, log },
        message,
        authorId,
      )
      await postToChat({ authorId, message })
    }
    return result
  }

  const recipients = await scheduled.resolveRecipients(targets)
  if (recipients.length === 0) {
    // Never public: the announcement was meant for somebody. The entry goes, or it would be due again every minute.
    log.warn(
      { targets, scheduledId },
      'The targets of the announcement have no recipients, it is sent to nobody',
    )
    if (scheduledEntry !== undefined) {
      // Not removed when it was edited meanwhile: the edit may have given it recipients, and the next run sends it.
      const isRemoved = await scheduled.settleUnchanged(scheduledEntry)
      if (!isRemoved) {
        return { outcome: 'sent', id: null }
      }
      // The route of an immediate announcement publishes by itself, but nobody tells the admin page that the pending
      // entry is gone when the scheduler drops it.
      publish([LiveUpdateTopic.ANNOUNCEMENTS])
    }
    return { outcome: 'nobody', id: null }
  }
  return await notifier.announceWithId(message, recipients, scheduledEntry)
}

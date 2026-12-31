import type { FastifyBaseLogger } from 'fastify'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import type { AnnouncementTarget } from '@repo/shared/src/api/general/announcements/announcementTargets.schema'
import type ScheduledAnnouncementsRepository from '../../db/repository/ScheduledAnnouncements'
import type Notifier from '../notifications/Notifier'
import type { AnnouncementResult } from '../notifications/Notifier'

interface SendAnnouncementDependencies {
  notifier: Pick<Notifier, 'announceWithId'>
  scheduled: Pick<
    ScheduledAnnouncementsRepository,
    'resolveRecipients' | 'removeUnchanged'
  >
  publish: (topics: LiveUpdateTopic[]) => void
  log: Pick<FastifyBaseLogger, 'warn'>
}

// The one path of an announcement to its recipients, for the route of an immediate one and for the scheduler. The
// recipients are resolved now, so a seat that changed since the entry was written counts. The outcome is `failed`
// when the announcement could not be stored and `recipientGone` when a recipient was deleted meanwhile, both for a
// caller that tries again later. An entry that was edited or moved into the future since the caller read it is not
// sent: `create` locks it and compares, and what is stored goes out at the next run (outcome `sent`, no id).
// It is `nobody` when the targets have no recipients, which is not an error.
export default async function sendAnnouncement(
  { notifier, scheduled, publish, log }: SendAnnouncementDependencies,
  entry: {
    message: string
    targets: AnnouncementTarget[]
    scheduledId?: number
    // how long it takes over the big screen, only for a public one
    takeoverSeconds?: number | null
    // the time the scheduler ran at: an entry that is no longer due by then is left alone
    dueBy?: Date
  },
): Promise<AnnouncementResult> {
  const { message, targets, scheduledId, dueBy, takeoverSeconds } = entry
  const scheduledEntry =
    scheduledId === undefined
      ? undefined
      : {
          id: scheduledId,
          message,
          targets,
          takeoverSeconds: takeoverSeconds ?? null,
          dueBy,
        }
  if (targets.length === 0) {
    return await notifier.announceWithId(
      message,
      null,
      scheduledEntry,
      takeoverSeconds,
    )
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
      const isRemoved = await scheduled.removeUnchanged(scheduledEntry)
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

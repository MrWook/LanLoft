import type { FastifyBaseLogger } from 'fastify'
import type { AnnouncementTarget } from '@repo/shared/src/api/general/announcements/announcementTargets.schema'
import type ScheduledAnnouncementsRepository from '../../db/repository/ScheduledAnnouncements'
import type Notifier from '../notifications/Notifier'
import type { AnnouncementResult } from '../notifications/Notifier'

interface SendAnnouncementDependencies {
  notifier: Pick<Notifier, 'announceWithId'>
  scheduled: Pick<
    ScheduledAnnouncementsRepository,
    'resolveRecipients' | 'remove'
  >
  log: Pick<FastifyBaseLogger, 'warn'>
}

// The one path of an announcement to its recipients, for the route of an immediate one and for the scheduler. The
// recipients are resolved now, so a seat that changed since the entry was written counts. The outcome is
// announcement could not be stored (`failed`) or a recipient was deleted meanwhile (`recipientGone`), for a caller
// that tries again later, and `nobody` when the targets have no recipients, which is not an error.
export default async function sendAnnouncement(
  { notifier, scheduled, log }: SendAnnouncementDependencies,
  entry: {
    message: string
    targets: AnnouncementTarget[]
    scheduledId?: number
  },
): Promise<AnnouncementResult> {
  const { message, targets, scheduledId } = entry
  if (targets.length === 0) {
    return await notifier.announceWithId(message, null, scheduledId)
  }

  const recipients = await scheduled.resolveRecipients(targets)
  if (recipients.length === 0) {
    // Never public: the announcement was meant for somebody. The entry goes, or it would be due again every minute.
    log.warn(
      { targets, scheduledId },
      'The targets of the announcement have no recipients, it is sent to nobody',
    )
    if (scheduledId !== undefined) {
      await scheduled.remove(scheduledId)
    }
    return { outcome: 'nobody', id: null }
  }
  return await notifier.announceWithId(message, recipients, scheduledId)
}

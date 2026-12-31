import type { FastifyBaseLogger } from 'fastify'
import type ScheduledAnnouncementsRepository from '../db/repository/ScheduledAnnouncements'
import type { DueScheduledAnnouncement } from '../db/repository/ScheduledAnnouncements'

export const ANNOUNCEMENT_SCHEDULER_INTERVAL_MS = 60_000
// An entry due longer ago than this is not sent any more: after a downtime or the restore of an older backup, "the
// tournament starts in 10 minutes" would go out however late. The duty, timetable and tournament reminders skip what
// already started for the same reason.
export const ANNOUNCEMENT_LATE_GRACE_MS = 15 * 60_000

interface SchedulerEntry {
  message: string
  targets: DueScheduledAnnouncement['targets']
  scheduledId: number
  authorId: number | null
  takeoverSeconds: number | null
  repeat: DueScheduledAnnouncement['repeat']
  dueBy: Date
}

interface AnnouncementSchedulerOptions {
  repository: Pick<ScheduledAnnouncementsRepository, 'findDue'>
  // The result is not read: an entry that was not stored stays and is due again at the next run.
  send: (entry: SchedulerEntry) => Promise<unknown>
  // Keeps a one-off entry that is too late as missed, or moves a repeating one on, without a send; its result is not
  // read either.
  skipLate: (entry: SchedulerEntry & { sendAt: Date }) => Promise<unknown>
  now?: () => Date
  intervalMs?: number
  log?: Pick<FastifyBaseLogger, 'error'>
}

export default class AnnouncementScheduler {
  private intervalId: NodeJS.Timeout | null = null

  private running?: Promise<void>

  constructor(private readonly options: AnnouncementSchedulerOptions) {}

  private async sendDue() {
    const { repository, send, skipLate, log } = this.options
    try {
      const now = (this.options.now ?? (() => new Date()))()
      const dueEntries = await repository.findDue(now)
      // One at a time and in the order of their time, so two announcements of one minute reach the users in order.
      for (const entry of dueEntries) {
        try {
          const scheduled = {
            message: entry.message,
            targets: entry.targets,
            scheduledId: entry.id,
            authorId: entry.createdBy,
            takeoverSeconds: entry.takeoverSeconds,
            repeat: entry.repeat,
            dueBy: now,
          }
          // An entry that failed until it got too late is skipped as well, so a send never goes out much past its time.
          if (
            now.getTime() - entry.sendAt.getTime() >
            ANNOUNCEMENT_LATE_GRACE_MS
          ) {
            await skipLate({ ...scheduled, sendAt: entry.sendAt })
            continue
          }
          // The entry is deleted with the announcement it becomes, so one that is not stored is simply due again at
          // the next run; the notifier has logged why. `dueBy` makes the send skip an entry that an edit moved into the
          // future since the read above, and one whose message or targets changed goes out at the next run.
          await send(scheduled)
        } catch (error) {
          // A failure of one entry must not keep the others from going out.
          log?.error(
            { err: error, scheduledId: entry.id },
            'Sending the scheduled announcement failed',
          )
        }
      }
    } catch (error) {
      log?.error({ err: error }, 'Looking for scheduled announcements failed')
    }
  }

  // Never rejects, a failure is logged; a run that is still going is awaited instead of started a second time.
  public async runNow() {
    this.running ??= this.sendDue().finally(() => {
      this.running = undefined
    })
    await this.running
  }

  public start() {
    if (this.intervalId !== null) {
      return
    }
    this.intervalId = setInterval(() => {
      void this.runNow()
    }, this.options.intervalMs ?? ANNOUNCEMENT_SCHEDULER_INTERVAL_MS)
  }

  public async stop() {
    if (this.intervalId !== null) {
      clearInterval(this.intervalId)
      this.intervalId = null
    }
    await this.running
  }
}

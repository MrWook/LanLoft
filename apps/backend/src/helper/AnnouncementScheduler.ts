import type { FastifyBaseLogger } from 'fastify'
import type ScheduledAnnouncementsRepository from '../db/repository/ScheduledAnnouncements'
import type { DueScheduledAnnouncement } from '../db/repository/ScheduledAnnouncements'

export const ANNOUNCEMENT_SCHEDULER_INTERVAL_MS = 60_000

interface AnnouncementSchedulerOptions {
  repository: Pick<ScheduledAnnouncementsRepository, 'findDue'>
  // The result is not read: an entry that was not stored stays and is due again at the next run.
  send: (entry: {
    message: string
    targets: DueScheduledAnnouncement['targets']
    scheduledId: number
    authorId: number | null
    takeoverSeconds: number | null
    repeat: DueScheduledAnnouncement['repeat']
    dueBy: Date
  }) => Promise<unknown>
  now?: () => Date
  intervalMs?: number
  log?: Pick<FastifyBaseLogger, 'error'>
}

export default class AnnouncementScheduler {
  private intervalId: NodeJS.Timeout | null = null

  private running?: Promise<void>

  constructor(private readonly options: AnnouncementSchedulerOptions) {}

  private async sendDue() {
    const { repository, send, log } = this.options
    try {
      const now = (this.options.now ?? (() => new Date()))()
      const dueEntries = await repository.findDue(now)
      // One at a time and in the order of their time, so two announcements of one minute reach the users in order.
      for (const entry of dueEntries) {
        try {
          // The entry is deleted with the announcement it becomes, so one that is not stored is simply due again at
          // the next run; the notifier has logged why. `dueBy` makes the send skip an entry that an edit moved into the
          // future since the read above, and one whose message or targets changed goes out at the next run.
          await send({
            message: entry.message,
            targets: entry.targets,
            scheduledId: entry.id,
            authorId: entry.createdBy,
            takeoverSeconds: entry.takeoverSeconds,
            repeat: entry.repeat,
            dueBy: now,
          })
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

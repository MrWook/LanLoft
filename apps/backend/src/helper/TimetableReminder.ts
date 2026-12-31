import type { FastifyBaseLogger } from 'fastify'
import type TimetableRemindersRepository from '../db/repository/TimetableReminders'
import type Notifier from '../services/notifications/Notifier'
import { NotificationKey } from '../services/notifications/messages'

export const REMINDER_LEAD_MINUTES = 10
export const TIMETABLE_REMINDER_INTERVAL_MS = 60_000

interface TimetableReminderOptions {
  repository: Pick<TimetableRemindersRepository, 'findDue' | 'markSent'>
  notifier: Pick<Notifier, 'notify'>
  timeZone: () => Promise<string>
  now?: () => Date
  intervalMs?: number
  log?: Pick<FastifyBaseLogger, 'error'>
}

export default class TimetableReminder {
  private intervalId: NodeJS.Timeout | null = null

  private running?: Promise<void>

  constructor(private readonly options: TimetableReminderOptions) {}

  private async remind() {
    const { repository, notifier, log } = this.options
    try {
      const now = (this.options.now ?? (() => new Date()))()
      const dueEntries = await repository.findDue(now, REMINDER_LEAD_MINUTES)
      if (dueEntries.length === 0) {
        return
      }
      const timeZone = await this.options.timeZone()
      for (const entry of dueEntries) {
        try {
          // notify never rejects in the app, but a failure of one entry must not keep the others from their reminder
          const isStored = await notifier.notify(
            entry.userIds,
            NotificationKey.TIMETABLE_REMINDER,
            { title: entry.title, time: formatTime(entry.start, timeZone) },
          )
          // marked only after a stored notification, so a failed one is tried again at the next poll; notify has logged
          // the failure already
          if (!isStored) {
            continue
          }
          await repository.markSent(
            entry.timetableId,
            entry.start,
            entry.userIds,
          )
        } catch (error) {
          log?.error(
            { err: error, timetableId: entry.timetableId },
            'Sending the timetable reminder failed',
          )
        }
      }
    } catch (error) {
      log?.error({ err: error }, 'Looking for timetable reminders failed')
    }
  }

  // never rejects, a failure is logged; a run that is still going is awaited instead of started a second time
  public async runNow() {
    this.running ??= this.remind().finally(() => {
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
    }, this.options.intervalMs ?? TIMETABLE_REMINDER_INTERVAL_MS)
  }

  public async stop() {
    if (this.intervalId !== null) {
      clearInterval(this.intervalId)
      this.intervalId = null
    }
    await this.running
  }
}

const formatTime = (date: Date, timeZone: string) =>
  new Intl.DateTimeFormat('de-DE', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date)

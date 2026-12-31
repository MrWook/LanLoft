import type { FastifyBaseLogger } from 'fastify'
import type TimetableRemindersRepository from '../db/repository/TimetableReminders'
import type TournamentRemindersRepository from '../db/repository/TournamentReminders'
import type Notifier from '../services/notifications/Notifier'
import formatTime from '../services/notifications/formatTime'
import { NotificationKey } from '../services/notifications/messages'

export const REMINDER_LEAD_MINUTES = 10
export const TIMETABLE_REMINDER_INTERVAL_MS = 60_000

interface TimetableReminderOptions {
  repository: Pick<TimetableRemindersRepository, 'findDue' | 'markSent'>
  tournamentRepository: Pick<
    TournamentRemindersRepository,
    'findDue' | 'markSent'
  >
  // the setting timetableShowTournaments: while it is off, no tournament start is reminded of, though the reminders stay
  showTournaments: () => Promise<boolean>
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
    const now = (this.options.now ?? (() => new Date()))()
    // each kind on its own, so a failure of the one doesn't keep the other from its reminders
    await this.remindEntries(now)
    await this.remindTournaments(now)
  }

  private async remindEntries(now: Date) {
    const { repository, notifier, log } = this.options
    try {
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

  private async remindTournaments(now: Date) {
    const { tournamentRepository, notifier, log } = this.options
    try {
      const isShowing = await this.options.showTournaments()
      if (!isShowing) {
        return
      }
      const dueTournaments = await tournamentRepository.findDue(
        now,
        REMINDER_LEAD_MINUTES,
      )
      if (dueTournaments.length === 0) {
        return
      }
      const timeZone = await this.options.timeZone()
      for (const tournament of dueTournaments) {
        try {
          const isStored = await notifier.notify(
            tournament.userIds,
            NotificationKey.TOURNAMENT_REMINDER,
            {
              title: tournament.title,
              time: formatTime(tournament.start, timeZone),
              tournamentId: tournament.tournamentId,
            },
          )
          // as with the entries, a notification that wasn't stored is tried again at the next poll
          if (!isStored) {
            continue
          }
          await tournamentRepository.markSent(
            tournament.tournamentId,
            tournament.start,
            tournament.userIds,
          )
        } catch (error) {
          log?.error(
            { err: error, tournamentId: tournament.tournamentId },
            'Sending the tournament reminder failed',
          )
        }
      }
    } catch (error) {
      log?.error({ err: error }, 'Looking for tournament reminders failed')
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

import type { FastifyBaseLogger } from 'fastify'
import type DutyShiftsRepository from '../db/repository/DutyShifts'
import type { DueDutyShift } from '../db/repository/DutyShifts'
import type SettingsRepository from '../db/repository/Settings'
import { DEFAULT_TIME_ZONE } from '../db/repository/Settings'
import type Notifier from '../services/notifications/Notifier'
import formatTime from '../services/notifications/formatTime'
import { NotificationKey } from '../services/notifications/messages'

export const DUTY_SHIFT_REMINDER_INTERVAL_MS = 60_000

interface DutyShiftReminderOptions {
  shifts: Pick<
    DutyShiftsRepository,
    'findDueReminders' | 'findDueUnheld' | 'markReminded' | 'markUnheldNotified'
  >
  settings: Pick<SettingsRepository, 'findValue'>
  notifier: Pick<Notifier, 'notify'>
  // The active users of the groups that hear about a shift without a holder
  findUnheldRecipientIds: () => Promise<number[]>
  now?: () => Date
  intervalMs?: number
  log?: Pick<FastifyBaseLogger, 'error'>
}

// The lead time in minutes, 0 for off, a missing or broken value counting as off
const parseLeadMinutes = (value: string | null): number => {
  const lead = Number(value)
  return Number.isInteger(lead) && lead > 0 ? lead : 0
}

export default class DutyShiftReminder {
  private intervalId: NodeJS.Timeout | null = null

  private running?: Promise<void>

  constructor(private readonly options: DutyShiftReminderOptions) {}

  private async remind(shift: DueDutyShift, userId: number, time: string) {
    const { shifts, notifier } = this.options
    // The note comes last in the text, so an omitted param would print the placeholder
    const isStored = await notifier.notify(
      [userId],
      NotificationKey.DUTY_SHIFT_REMINDER,
      { title: shift.title, time, note: shift.note ?? '' },
    )
    // Marked only after a stored notification, so a failed one is tried again at the next tick; notify has logged the
    // failure already. The conditional update fails for a shift that another tick changed meanwhile; a take in between
    // leaves at worst one stale reminder to the old holder.
    if (!isStored) {
      return
    }
    // The guard of markReminded protects the mark, not the send: its result is ignored, as a lost race only means that
    // the next tick looks at the shift again.
    await shifts.markReminded(shift.id, userId, shift.remindedUserId)
  }

  private async warnUnheld(shift: DueDutyShift, time: string) {
    const { shifts, notifier } = this.options
    const recipients = await this.options.findUnheldRecipientIds()
    const isStored = await notifier.notify(
      recipients,
      NotificationKey.DUTY_SHIFT_UNHELD,
      { title: shift.title, time },
    )
    if (!isStored) {
      return
    }
    // As above, the result is ignored on purpose.
    await shifts.markUnheldNotified(shift.id)
  }

  private async run(now: Date) {
    const { shifts, settings, log } = this.options
    try {
      const lead = parseLeadMinutes(
        await settings.findValue('dutyReminderMinutes'),
      )
      if (lead === 0) {
        return
      }
      const reminders = await shifts.findDueReminders(now, lead)
      const unheld = await shifts.findDueUnheld(now, lead)
      if (reminders.length === 0 && unheld.length === 0) {
        return
      }
      const timeZone =
        (await settings.findValue('timeZone')) ?? DEFAULT_TIME_ZONE
      for (const shift of reminders) {
        const { userId } = shift
        if (userId === null) {
          continue
        }
        try {
          await this.remind(shift, userId, formatTime(shift.start, timeZone))
        } catch (error) {
          // a failure of one shift must not keep the others from their reminder
          log?.error(
            { err: error, shiftId: shift.id },
            'Sending the duty shift reminder failed',
          )
        }
      }
      for (const shift of unheld) {
        try {
          await this.warnUnheld(shift, formatTime(shift.start, timeZone))
        } catch (error) {
          log?.error(
            { err: error, shiftId: shift.id },
            'Sending the notice about a duty shift without a holder failed',
          )
        }
      }
    } catch (error) {
      log?.error({ err: error }, 'Looking for duty shift reminders failed')
    }
  }

  // Never rejects, a failure is logged and the next tick tries again; a tick that is still going is awaited instead
  // of started a second time
  public async tick(now: Date) {
    this.running ??= this.run(now).finally(() => {
      this.running = undefined
    })
    await this.running
  }

  public start() {
    if (this.intervalId !== null) {
      return
    }
    this.intervalId = setInterval(() => {
      void this.tick((this.options.now ?? (() => new Date()))())
    }, this.options.intervalMs ?? DUTY_SHIFT_REMINDER_INTERVAL_MS)
  }

  public async stop() {
    if (this.intervalId !== null) {
      clearInterval(this.intervalId)
      this.intervalId = null
    }
    await this.running
  }
}

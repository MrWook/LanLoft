import type { FastifyBaseLogger } from 'fastify'
import type HelpDeskTicketsRepository from '../db/repository/HelpDeskTickets'
import type { DueHelpDeskReminder } from '../db/repository/HelpDeskTickets'
import type SettingsRepository from '../db/repository/Settings'
import type Notifier from '../services/notifications/Notifier'
import { NotificationKey } from '../services/notifications/messages'
import { HelpDeskCategory } from '@repo/shared/src/api/general/helpDesk/helpDeskFields.schema'

export type { DueHelpDeskReminder }

export const HELP_DESK_REMINDER_INTERVAL_MS = 60_000

interface HelpDeskReminderOptions {
  tickets: Pick<
    HelpDeskTicketsRepository,
    'findDueReminders' | 'advanceReminderStage'
  >
  settings: Pick<SettingsRepository, 'findValue'>
  // Whether the help desk's menu entry is on: a page switched off answers 404, so its reminders would lead nowhere
  isActive: () => Promise<boolean>
  notifier: Pick<Notifier, 'notify'>
  // The users of the running shifts, except the asker
  findDutyUserIds: (now: Date, askerId: number | null) => Promise<number[]>
  // The active users of the orga group
  findOrgaUserIds: () => Promise<number[]>
  now?: () => Date
  intervalMs?: number
  log?: Pick<FastifyBaseLogger, 'error'>
}

// The delay in minutes, 0 for off, a missing or broken value counting as off
const parseDelayMinutes = (value: string | null): number => {
  const delay = Number(value)
  return Number.isInteger(delay) && delay > 0 ? delay : 0
}

// The key and params of a reminder. A request names its text, not its category: the category is an enum value that has
// no wording in the texts. A password request has no text without the place the asker typed, so it names what is
// waiting and the typed name, like the message of the request itself.
const reminderMessage = ({
  category,
  claimedName,
  seatLabel,
  text,
}: Readonly<DueHelpDeskReminder>): [
  NotificationKey,
  Record<string, string>,
] => {
  if (category === HelpDeskCategory.PASSWORD) {
    return [
      text === ''
        ? NotificationKey.HELP_DESK_PASSWORD_REMINDER_NO_TEXT
        : NotificationKey.HELP_DESK_PASSWORD_REMINDER,
      { displayName: claimedName ?? '', text },
    ]
  }
  return [
    seatLabel === null
      ? NotificationKey.HELP_DESK_REMINDER_NO_SEAT
      : NotificationKey.HELP_DESK_REMINDER,
    { seat: seatLabel ?? '', text },
  ]
}

export default class HelpDeskReminder {
  private intervalId: NodeJS.Timeout | null = null

  private running?: Promise<void>

  constructor(private readonly options: HelpDeskReminderOptions) {}

  private async remind(ticket: DueHelpDeskReminder, now: Date) {
    const { tickets, notifier } = this.options
    // Marked before notifying: a reminder lost to a crash in between is accepted, a double one is not. The update
    // also fails for a ticket claimed or closed since the read, and for one a second tick took.
    const from = ticket.nextStage === 1 ? 0 : 1
    const isAdvanced = await tickets.advanceReminderStage(ticket.id, from)
    if (!isAdvanced) {
      return
    }
    // Both stages leave out the asker, who may sit in the duty or the orga group themselves. The user of a password
    // request is only the account its typed name matched, not who asked, so it is told like the request itself told
    // it.
    const askerId =
      ticket.category === HelpDeskCategory.PASSWORD ? null : ticket.userId
    const recipients =
      ticket.nextStage === 1
        ? await this.options.findDutyUserIds(now, askerId)
        : await this.options.findOrgaUserIds()
    const [key, params] = reminderMessage(ticket)
    // The notifier takes no null, and a request without an asker has nobody to leave out.
    await notifier.notify(
      [...new Set(recipients)],
      key,
      params,
      askerId ?? undefined,
    )
  }

  // Never rejects, a failure is logged and the next tick tries again
  public async tick(now: Date) {
    const { tickets, settings, isActive, log } = this.options
    try {
      // The tickets still open when the orga switches the help desk off (at the end of the party) wait without
      // reminders. Switched on again, the overdue ones are reminded on the next ticks, as they still wait.
      const isHelpDeskActive = await isActive()
      if (!isHelpDeskActive) {
        return
      }
      const delay = parseDelayMinutes(
        await settings.findValue('helpDeskReminderMinutes'),
      )
      if (delay === 0) {
        return
      }
      const due = await tickets.findDueReminders(now, delay)
      for (const ticket of due) {
        try {
          await this.remind(ticket, now)
        } catch (error) {
          // a failure of one ticket must not keep the others from their reminder
          log?.error(
            { err: error, ticketId: ticket.id },
            'Sending the help desk reminder failed',
          )
        }
      }
    } catch (error) {
      log?.error({ err: error }, 'Looking for help desk reminders failed')
    }
  }

  public start() {
    if (this.intervalId !== null) {
      return
    }
    this.intervalId = setInterval(() => {
      // a tick that is still going is awaited instead of started a second time
      this.running ??= this.tick(
        (this.options.now ?? (() => new Date()))(),
      ).finally(() => {
        this.running = undefined
      })
    }, this.options.intervalMs ?? HELP_DESK_REMINDER_INTERVAL_MS)
  }

  public async stop() {
    if (this.intervalId !== null) {
      clearInterval(this.intervalId)
      this.intervalId = null
    }
    await this.running
  }
}

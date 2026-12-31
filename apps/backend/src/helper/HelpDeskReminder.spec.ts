import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { FastifyBaseLogger } from 'fastify'
import { QuietHoursMode } from '@repo/shared/src/api/notificationAreas'
import { HelpDeskCategory } from '@repo/shared/src/api/general/helpDesk/helpDeskFields.schema'
import HelpDeskReminder, { type DueHelpDeskReminder } from './HelpDeskReminder'
import Notifier from '../services/notifications/Notifier'
import { NotificationKey } from '../services/notifications/messages'

const DELAY = 10
const minutes = (count: number) => count * 60_000
const START = new Date('2026-11-20T12:00:00Z')
const at = (minutesAfterStart: number) =>
  new Date(START.getTime() + minutes(minutesAfterStart))

interface FakeTicket {
  id: number
  userId: number
  category: HelpDeskCategory
  text: string
  seatLabel: string | null
  claimedName: string | null
  queuedAt: Date
  reminderStage: number
  isClaimed: boolean
  isClosed: boolean
}

// Mirrors the repository's queries, so the specs of the timer see the state the database would keep
const setup = (initialSetting: string | null = String(DELAY)) => {
  const tickets: FakeTicket[] = []
  let setting = initialSetting
  const isActive = vi.fn(() => Promise.resolve(true))
  const findDueReminders = vi.fn(
    (now: Date, delayMinutes: number): Promise<DueHelpDeskReminder[]> =>
      Promise.resolve(
        tickets
          .filter((ticket) => !ticket.isClaimed && !ticket.isClosed)
          .flatMap((ticket): DueHelpDeskReminder[] => {
            const waitedMs = now.getTime() - ticket.queuedAt.getTime()
            if (
              ticket.reminderStage === 0 &&
              waitedMs >= minutes(delayMinutes)
            ) {
              return [{ ...ticket, nextStage: 1 }]
            }
            if (
              ticket.reminderStage === 1 &&
              waitedMs >= minutes(delayMinutes * 2)
            ) {
              return [{ ...ticket, nextStage: 2 }]
            }
            return []
          }),
      ),
  )
  const advanceReminderStage = vi.fn(
    (id: number, from: 0 | 1): Promise<boolean> => {
      const ticket = tickets.find((candidate) => candidate.id === id)
      if (
        ticket?.reminderStage !== from ||
        ticket.isClaimed ||
        ticket.isClosed
      ) {
        return Promise.resolve(false)
      }
      ticket.reminderStage = from + 1
      return Promise.resolve(true)
    },
  )
  const notify = vi.fn<Notifier['notify']>().mockResolvedValue(true)
  const findDuty = vi.fn().mockResolvedValue([7])
  const findOrga = vi.fn().mockResolvedValue([8, 9])
  const log = { error: vi.fn() }
  const reminder = new HelpDeskReminder({
    tickets: { findDueReminders, advanceReminderStage },
    settings: { findValue: () => Promise.resolve(setting) },
    isActive,
    notifier: { notify },
    findDutyUserIds: findDuty,
    findOrgaUserIds: findOrga,
    now: () => START,
    log,
  })
  const add = (overrides: Partial<FakeTicket> = {}) => {
    const ticket: FakeTicket = {
      id: tickets.length + 1,
      userId: 3,
      category: HelpDeskCategory.OTHER,
      text: 'Kabel',
      seatLabel: 'A3',
      claimedName: null,
      queuedAt: START,
      reminderStage: 0,
      isClaimed: false,
      isClosed: false,
      ...overrides,
    }
    tickets.push(ticket)
    return ticket
  }
  return {
    reminder,
    add,
    notify,
    findDuty,
    findOrga,
    findDueReminders,
    advanceReminderStage,
    isActive,
    log,
    setSetting: (value: string | null) => {
      setting = value
    },
  }
}

describe('HelpDeskReminder', () => {
  it('reminds the duty after the delay', async () => {
    const { reminder, add, notify, findDuty } = setup()
    const ticket = add()

    await reminder.tick(at(DELAY - 1))
    expect(notify).not.toHaveBeenCalled()

    await reminder.tick(at(DELAY))

    expect(findDuty).toHaveBeenCalledWith(at(DELAY), ticket.userId)
    expect(notify).toHaveBeenCalledExactlyOnceWith(
      [7],
      NotificationKey.HELP_DESK_REMINDER,
      { seat: 'A3', text: 'Kabel' },
      3,
    )
  })

  it('reminds nobody while the help desk is switched off', async () => {
    const { reminder, add, notify, isActive, advanceReminderStage } = setup()
    isActive.mockResolvedValue(false)
    add()

    await reminder.tick(at(DELAY))
    await reminder.tick(at(DELAY * 2))

    expect(advanceReminderStage).not.toHaveBeenCalled()
    expect(notify).not.toHaveBeenCalled()
  })

  it('reminds of a waiting ticket once the help desk is on again', async () => {
    const { reminder, add, notify, isActive } = setup()
    isActive.mockResolvedValue(false)
    add()
    await reminder.tick(at(DELAY))

    isActive.mockResolvedValue(true)
    await reminder.tick(at(DELAY + 1))

    expect(notify).toHaveBeenCalledExactlyOnceWith(
      [7],
      NotificationKey.HELP_DESK_REMINDER,
      { seat: 'A3', text: 'Kabel' },
      3,
    )
  })

  it('uses the key without a seat for a ticket without one', async () => {
    const { reminder, add, notify } = setup()
    add({ seatLabel: null })

    await reminder.tick(at(DELAY))

    expect(notify).toHaveBeenCalledExactlyOnceWith(
      [7],
      NotificationKey.HELP_DESK_REMINDER_NO_SEAT,
      { seat: '', text: 'Kabel' },
      3,
    )
  })

  it('names the request in the push, not its category enum value', async () => {
    const { reminder, add, notify } = setup()
    add({ category: HelpDeskCategory.NETWORK, text: 'Kein Netz' })

    await reminder.tick(at(DELAY))

    const params = notify.mock.calls.at(0)?.at(2)
    expect(params).toEqual({ seat: 'A3', text: 'Kein Netz' })
    expect(JSON.stringify(params)).not.toContain(HelpDeskCategory.NETWORK)
  })

  it('names what a password request waits for and the typed name', async () => {
    const { reminder, add, notify, findDuty } = setup()
    add({
      category: HelpDeskCategory.PASSWORD,
      text: 'Tisch 4',
      claimedName: 'Gast42',
    })
    add({ category: HelpDeskCategory.PASSWORD, text: '', claimedName: 'Gast7' })

    await reminder.tick(at(DELAY))

    expect(notify).toHaveBeenNthCalledWith(
      1,
      [7],
      NotificationKey.HELP_DESK_PASSWORD_REMINDER,
      { displayName: 'Gast42', text: 'Tisch 4' },
      undefined,
    )
    expect(notify).toHaveBeenNthCalledWith(
      2,
      [7],
      NotificationKey.HELP_DESK_PASSWORD_REMINDER_NO_TEXT,
      { displayName: 'Gast7', text: '' },
      undefined,
    )
    // the account the typed name matched may not have asked, so it is not left out, as the request didn't leave it out
    expect(findDuty).toHaveBeenCalledWith(at(DELAY), null)
  })

  it('leaves nobody out of the orga reminder of a password request', async () => {
    const { reminder, add, notify, findOrga } = setup()
    findOrga.mockResolvedValue([3, 8])
    add({ category: HelpDeskCategory.PASSWORD, text: '', claimedName: 'Gast7' })

    await reminder.tick(at(DELAY))
    await reminder.tick(at(DELAY * 2))

    expect(notify).toHaveBeenLastCalledWith(
      [3, 8],
      NotificationKey.HELP_DESK_PASSWORD_REMINDER_NO_TEXT,
      { displayName: 'Gast7', text: '' },
      undefined,
    )
  })

  it('leaves the asker out of the orga reminder', async () => {
    const { reminder, add, notify, findOrga } = setup()
    findOrga.mockResolvedValue([3, 8])
    const ticket = add()
    await reminder.tick(at(DELAY))
    notify.mockClear()

    await reminder.tick(at(DELAY * 2))

    expect(notify).toHaveBeenCalledExactlyOnceWith(
      [3, 8],
      NotificationKey.HELP_DESK_REMINDER,
      { seat: 'A3', text: 'Kabel' },
      ticket.userId,
    )
  })

  it('reminds the orga after twice the delay', async () => {
    const { reminder, add, notify, findOrga } = setup()
    add()
    await reminder.tick(at(DELAY))
    notify.mockClear()

    await reminder.tick(at(DELAY * 2 - 1))
    expect(notify).not.toHaveBeenCalled()
    await reminder.tick(at(DELAY * 2))

    expect(findOrga).toHaveBeenCalledOnce()
    expect(notify).toHaveBeenCalledExactlyOnceWith(
      [8, 9],
      NotificationKey.HELP_DESK_REMINDER,
      { seat: 'A3', text: 'Kabel' },
      3,
    )
  })

  it('reminds only the duty of a ticket that is past twice the delay at the first tick', async () => {
    const { reminder, add, notify } = setup()
    add()

    await reminder.tick(at(DELAY * 3))
    expect(notify).toHaveBeenCalledExactlyOnceWith(
      [7],
      expect.anything() as unknown,
      expect.anything() as unknown,
      3,
    )
    await reminder.tick(at(DELAY * 3 + 1))

    expect(notify).toHaveBeenCalledTimes(2)
    expect(notify).toHaveBeenLastCalledWith(
      [8, 9],
      NotificationKey.HELP_DESK_REMINDER,
      expect.anything() as unknown,
      3,
    )
  })

  it('sends nothing after the second', async () => {
    const { reminder, add, notify } = setup()
    add()
    await reminder.tick(at(DELAY))
    await reminder.tick(at(DELAY * 2))
    notify.mockClear()

    await reminder.tick(at(DELAY * 10))

    expect(notify).not.toHaveBeenCalled()
  })

  it('sends nothing for a claimed or closed ticket', async () => {
    const { reminder, add, notify } = setup()
    add({ isClaimed: true })
    add({ isClosed: true })

    await reminder.tick(at(DELAY * 3))

    expect(notify).not.toHaveBeenCalled()
  })

  it('sends nothing for a ticket claimed meanwhile', async () => {
    const { reminder, add, notify, findDueReminders } = setup()
    const ticket = add()
    findDueReminders.mockImplementationOnce((now, delay) => {
      const due = [
        {
          ...ticket,
          nextStage: 1 as const,
        },
      ]
      // claimed between the read and the update
      ticket.isClaimed = true
      return Promise.resolve(now > at(delay) ? due : [])
    })

    await reminder.tick(at(DELAY))

    expect(notify).not.toHaveBeenCalled()
  })

  it('does nothing with the setting at 0', async () => {
    const { reminder, add, notify, findDueReminders } = setup('0')
    add()

    await reminder.tick(at(DELAY * 10))

    expect(findDueReminders).not.toHaveBeenCalled()
    expect(notify).not.toHaveBeenCalled()
  })

  it('does nothing without a valid setting', async () => {
    const { reminder, add, notify, setSetting } = setup()
    add()

    setSetting(null)
    await reminder.tick(at(DELAY * 10))
    setSetting('abc')
    await reminder.tick(at(DELAY * 10))

    expect(notify).not.toHaveBeenCalled()
  })

  it('starts again after a release', async () => {
    const { reminder, add, notify } = setup()
    const ticket = add()
    await reminder.tick(at(DELAY))
    await reminder.tick(at(DELAY * 2))
    expect(notify).toHaveBeenCalledTimes(2)
    notify.mockClear()

    // what release() does: the ticket joins the queue again
    ticket.queuedAt = at(30)
    ticket.reminderStage = 0
    await reminder.tick(at(30 + DELAY))
    await reminder.tick(at(30 + DELAY * 2))

    expect(notify).toHaveBeenCalledTimes(2)
    expect(notify).toHaveBeenNthCalledWith(
      1,
      [7],
      NotificationKey.HELP_DESK_REMINDER,
      expect.anything() as unknown,
      3,
    )
    expect(notify).toHaveBeenNthCalledWith(
      2,
      [8, 9],
      NotificationKey.HELP_DESK_REMINDER,
      expect.anything() as unknown,
      3,
    )
  })

  it('sends once when two ticks overlap', async () => {
    const { reminder, add, notify } = setup()
    add()

    await Promise.all([reminder.tick(at(DELAY)), reminder.tick(at(DELAY))])

    expect(notify).toHaveBeenCalledOnce()
  })

  it('never sends a stage twice', async () => {
    const { reminder, add, notify, setSetting } = setup()
    add()
    await reminder.tick(at(DELAY))
    notify.mockClear()

    // the delay is raised after the ticket reached stage 1: its first stage is not due again
    setSetting('30')
    await reminder.tick(at(DELAY + 1))
    await reminder.tick(at(DELAY + 2))
    expect(notify).not.toHaveBeenCalled()

    // and the second stage follows once twice the new delay has passed
    await reminder.tick(at(60))
    await reminder.tick(at(61))
    expect(notify).toHaveBeenCalledExactlyOnceWith(
      [8, 9],
      NotificationKey.HELP_DESK_REMINDER,
      expect.anything() as unknown,
      3,
    )
  })

  it('notifies each recipient once per stage', async () => {
    const { reminder, add, notify, findDuty, findOrga } = setup()
    findDuty.mockResolvedValue([7, 8, 7])
    findOrga.mockResolvedValue([8, 9, 9])
    add()

    await reminder.tick(at(DELAY))
    await reminder.tick(at(DELAY * 2))

    expect(notify).toHaveBeenCalledTimes(2)
    expect(notify).toHaveBeenNthCalledWith(
      1,
      [7, 8],
      NotificationKey.HELP_DESK_REMINDER,
      expect.anything() as unknown,
      3,
    )
    expect(notify).toHaveBeenNthCalledWith(
      2,
      [8, 9],
      NotificationKey.HELP_DESK_REMINDER,
      expect.anything() as unknown,
      3,
    )
  })

  it('logs a failure and tries the next tick', async () => {
    const { reminder, add, notify, findDueReminders, log } = setup()
    add()
    findDueReminders.mockRejectedValueOnce(new Error('db down'))

    await expect(reminder.tick(at(DELAY))).resolves.toBeUndefined()
    expect(log.error).toHaveBeenCalledOnce()
    expect(notify).not.toHaveBeenCalled()

    await reminder.tick(at(DELAY + 1))

    expect(notify).toHaveBeenCalledOnce()
  })

  it('keeps going with the next ticket after a failure', async () => {
    const { reminder, add, notify, findDuty, log } = setup()
    add()
    add()
    findDuty.mockRejectedValueOnce(new Error('db down'))

    await reminder.tick(at(DELAY))

    expect(log.error).toHaveBeenCalledOnce()
    expect(notify).toHaveBeenCalledOnce()
  })

  describe('timer', () => {
    beforeEach(() => {
      vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
    })

    afterEach(() => {
      vi.clearAllTimers()
      vi.useRealTimers()
    })

    it('ticks every minute once started and stops on stop', async () => {
      const { reminder, findDueReminders, add } = setup()
      add()

      reminder.start()
      reminder.start()
      await vi.advanceTimersByTimeAsync(60_000)
      expect(findDueReminders).toHaveBeenCalledTimes(1)

      await reminder.stop()
      await vi.advanceTimersByTimeAsync(120_000)
      expect(findDueReminders).toHaveBeenCalledTimes(1)
    })
  })

  it('holds back in quiet hours', async () => {
    const create = vi.fn().mockResolvedValue({ id: 1 })
    const send = vi.fn().mockResolvedValue(undefined)
    const settingValues: Record<string, string> = {
      language: 'en',
      timeZone: 'Europe/Berlin',
      quietHoursStart: '01:00',
      quietHoursEnd: '09:00',
    }
    // 02:00 in Berlin
    const night = new Date('2026-11-20T01:00:00Z')
    const notifier = new Notifier({
      announcements: { create },
      settings: {
        findValue: (name: string) =>
          Promise.resolve(settingValues[name] ?? null),
      },
      preferences: {
        findByUserIds: vi.fn().mockResolvedValue(
          new Map([
            [
              7,
              {
                mutedAreas: [],
                quietHoursMode: QuietHoursMode.DEFAULT,
                quietHoursStart: null,
                quietHoursEnd: null,
                doNotDisturbUntil: null,
              },
            ],
          ]),
        ),
      },
      activeUserIds: vi.fn().mockResolvedValue([7]),
      publish: vi.fn(),
      push: { send },
      log: { error: vi.fn(), warn: vi.fn() } as unknown as FastifyBaseLogger,
      now: () => night,
    })
    const { add, findDueReminders, advanceReminderStage } = setup()
    add({ queuedAt: new Date(night.getTime() - minutes(DELAY)) })
    const reminder = new HelpDeskReminder({
      tickets: { findDueReminders, advanceReminderStage },
      settings: { findValue: () => Promise.resolve(String(DELAY)) },
      isActive: () => Promise.resolve(true),
      notifier,
      findDutyUserIds: () => Promise.resolve([7]),
      findOrgaUserIds: () => Promise.resolve([8]),
      log: { error: vi.fn() },
    })

    await reminder.tick(night)

    expect(create).toHaveBeenCalledOnce()
    expect(send).not.toHaveBeenCalled()
  })
})

import { describe, expect, it, vi } from 'vitest'
import DutyShiftReminder from './DutyShiftReminder'
import type { DueDutyShift } from '../db/repository/DutyShifts'
import type Notifier from '../services/notifications/Notifier'
import { NotificationKey } from '../services/notifications/messages'

const LEAD = 15
const minutes = (count: number) => count * 60_000
const NOW = new Date('2026-11-20T12:00:00Z')
const startIn = (minutesFromNow: number) =>
  new Date(NOW.getTime() + minutes(minutesFromNow))

interface FakeShift extends DueDutyShift {
  unheldNotifiedAt: Date | null
}

// Mirrors the repository's queries, so the specs see the state the database would keep
const setup = (initialLead: string | null = String(LEAD)) => {
  const shifts: FakeShift[] = []
  let lead = initialLead
  const within = (shift: FakeShift, now: Date, leadMinutes: number) =>
    shift.start > now &&
    shift.start <= new Date(now.getTime() + minutes(leadMinutes))
  const findDueReminders = vi.fn((now: Date, leadMinutes: number) =>
    Promise.resolve(
      shifts.filter(
        (shift) =>
          within(shift, now, leadMinutes) &&
          shift.userId !== null &&
          shift.remindedUserId !== shift.userId,
      ),
    ),
  )
  const findDueUnheld = vi.fn((now: Date, leadMinutes: number) =>
    Promise.resolve(
      shifts.filter(
        (shift) =>
          within(shift, now, leadMinutes) &&
          shift.userId === null &&
          shift.unheldNotifiedAt === null,
      ),
    ),
  )
  const markReminded = vi.fn(
    (id: number, userId: number, previous: number | null) => {
      const shift = shifts.find((candidate) => candidate.id === id)
      if (shift?.remindedUserId !== previous) {
        return Promise.resolve(false)
      }
      shift.remindedUserId = userId
      return Promise.resolve(true)
    },
  )
  const markUnheldNotified = vi.fn((id: number) => {
    const shift = shifts.find((candidate) => candidate.id === id)
    if (shift?.unheldNotifiedAt !== null) {
      return Promise.resolve(false)
    }
    shift.unheldNotifiedAt = NOW
    return Promise.resolve(true)
  })
  const notify = vi.fn<Notifier['notify']>().mockResolvedValue(true)
  const log = { error: vi.fn() }
  const reminder = new DutyShiftReminder({
    shifts: {
      findDueReminders,
      findDueUnheld,
      markReminded,
      markUnheldNotified,
    },
    settings: {
      findValue: (key) =>
        Promise.resolve(
          key === 'dutyReminderMinutes'
            ? lead
            : key === 'timeZone'
              ? 'Europe/Berlin'
              : null,
        ),
    },
    notifier: { notify },
    findUnheldRecipientIds: () => Promise.resolve([8, 9]),
    log,
  })
  const add = (overrides: Partial<FakeShift> = {}) => {
    const shift: FakeShift = {
      id: shifts.length + 1,
      title: 'Bar',
      userId: 3,
      start: startIn(10),
      note: null,
      remindedUserId: null,
      unheldNotifiedAt: null,
      ...overrides,
    }
    shifts.push(shift)
    return shift
  }
  return {
    reminder,
    add,
    notify,
    markReminded,
    log,
    setLead: (value: string | null) => {
      lead = value
    },
  }
}

describe('DutyShiftReminder', () => {
  it('reminds the holder within the lead time', async () => {
    const { reminder, add, notify } = setup()
    add({ note: 'Bring ice' })

    await reminder.tick(NOW)

    expect(notify).toHaveBeenCalledExactlyOnceWith(
      [3],
      NotificationKey.DUTY_SHIFT_REMINDER,
      // 13:10 in Berlin
      { title: 'Bar', time: '13:10', note: 'Bring ice' },
    )
  })

  it('passes an empty note for a shift without one', async () => {
    const { reminder, add, notify } = setup()
    add()

    await reminder.tick(NOW)

    expect(notify).toHaveBeenCalledWith(
      [3],
      NotificationKey.DUTY_SHIFT_REMINDER,
      expect.objectContaining({ note: '' }),
    )
  })

  it('does not remind before the lead time', async () => {
    const { reminder, add, notify } = setup()
    add({ start: startIn(LEAD + 1) })

    await reminder.tick(NOW)

    expect(notify).not.toHaveBeenCalled()
  })

  it('reminds only once for the same holder', async () => {
    const { reminder, add, notify } = setup()
    add()

    await reminder.tick(NOW)
    await reminder.tick(startIn(1))

    expect(notify).toHaveBeenCalledOnce()
  })

  it('sends once when two ticks overlap', async () => {
    const { reminder, add, notify } = setup()
    add()

    await Promise.all([reminder.tick(NOW), reminder.tick(NOW)])

    expect(notify).toHaveBeenCalledOnce()
  })

  it('retries after a failed notification', async () => {
    const { reminder, add, notify } = setup()
    const shift = add()
    notify.mockResolvedValueOnce(false)

    await reminder.tick(NOW)
    expect(shift.remindedUserId).toBeNull()

    await reminder.tick(startIn(1))

    expect(notify).toHaveBeenCalledTimes(2)
    expect(shift.remindedUserId).toBe(3)
  })

  it('keeps going after a failure of one shift', async () => {
    const { reminder, add, notify, log } = setup()
    add()
    add({ id: 2, userId: 4 })
    notify.mockRejectedValueOnce(new Error('boom'))

    await reminder.tick(NOW)

    expect(notify).toHaveBeenCalledTimes(2)
    expect(log.error).toHaveBeenCalledOnce()
  })

  it('reminds a new holder after a take', async () => {
    const { reminder, add, notify } = setup()
    const shift = add()
    await reminder.tick(NOW)

    shift.userId = 5
    await reminder.tick(startIn(1))

    expect(notify).toHaveBeenLastCalledWith(
      [5],
      NotificationKey.DUTY_SHIFT_REMINDER,
      expect.objectContaining({ title: 'Bar' }),
    )
    expect(notify).toHaveBeenCalledTimes(2)
  })

  it('does not remind after the start', async () => {
    const { reminder, add, notify } = setup()
    const shift = add()
    await reminder.tick(NOW)

    shift.userId = 5
    await reminder.tick(startIn(11))

    expect(notify).toHaveBeenCalledOnce()
  })

  it('does nothing with the setting at 0', async () => {
    const { reminder, add, notify } = setup('0')
    add()
    add({ userId: null })

    await reminder.tick(NOW)

    expect(notify).not.toHaveBeenCalled()
  })

  it('reads the lead time on each tick', async () => {
    const { reminder, add, notify, setLead } = setup()
    const near = add({ start: startIn(10) })
    const far = add({ start: startIn(45), userId: 4 })
    await reminder.tick(NOW)
    expect(notify).toHaveBeenCalledOnce()

    setLead('60')
    await reminder.tick(NOW)

    expect(notify).toHaveBeenCalledTimes(2)
    expect(near.remindedUserId).toBe(3)
    expect(far.remindedUserId).toBe(4)
  })

  it('notifies orga and admin once about a shift without a holder', async () => {
    const { reminder, add, notify } = setup()
    add({ userId: null })

    await reminder.tick(NOW)
    await reminder.tick(startIn(1))

    expect(notify).toHaveBeenCalledExactlyOnceWith(
      [8, 9],
      NotificationKey.DUTY_SHIFT_UNHELD,
      { title: 'Bar', time: '13:10' },
    )
  })
})

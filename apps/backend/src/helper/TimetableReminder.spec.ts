import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import TimetableReminder, { REMINDER_LEAD_MINUTES } from './TimetableReminder'
import { NotificationKey } from '../services/notifications/messages'
import type { DueTimetableReminder } from '../db/repository/TimetableReminders'
import type { DueTournamentReminder } from '../db/repository/TournamentReminders'

const now = new Date('2026-11-20T12:00:00Z')
const due = (
  overrides: Partial<DueTimetableReminder>,
): DueTimetableReminder => ({
  timetableId: 1,
  title: 'Opening',
  start: new Date('2026-11-20T12:05:00Z'),
  userIds: [5, 6],
  ...overrides,
})

const findDue =
  vi.fn<(now: Date, lead: number) => Promise<DueTimetableReminder[]>>()
const markSent =
  vi.fn<
    (timetableId: number, start: Date, userIds: number[]) => Promise<void>
  >()
const dueTournament = (
  overrides: Partial<DueTournamentReminder>,
): DueTournamentReminder => ({
  tournamentId: 3,
  title: 'LAN Cup',
  start: new Date('2026-11-20T12:08:00Z'),
  userIds: [5, 9],
  ...overrides,
})

const findDueTournaments =
  vi.fn<(now: Date, lead: number) => Promise<DueTournamentReminder[]>>()
const markSentTournament =
  vi.fn<
    (
      tournamentId: number,
      start: Date,
      userIds: readonly number[],
    ) => Promise<void>
  >()
const showTournaments = vi.fn<() => Promise<boolean>>()
const notify = vi.fn()
const log = { error: vi.fn() }

const createReminder = () =>
  new TimetableReminder({
    repository: { findDue, markSent },
    tournamentRepository: {
      findDue: findDueTournaments,
      markSent: markSentTournament,
    },
    showTournaments,
    notifier: { notify },
    timeZone: async () => 'Europe/Berlin',
    now: () => now,
    log,
  })

describe('TimetableReminder', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
    findDue.mockReset().mockResolvedValue([])
    markSent.mockReset().mockResolvedValue()
    findDueTournaments.mockReset().mockResolvedValue([])
    markSentTournament.mockReset().mockResolvedValue()
    showTournaments.mockReset().mockResolvedValue(true)
    notify.mockReset().mockResolvedValue(true)
    log.error.mockReset()
  })

  afterEach(() => {
    vi.clearAllTimers()
    vi.useRealTimers()
  })

  it('should look for the entries that start within the lead time', async () => {
    await createReminder().runNow()

    expect(findDue).toHaveBeenCalledExactlyOnceWith(now, REMINDER_LEAD_MINUTES)
    expect(REMINDER_LEAD_MINUTES).toBe(10)
  })

  it('should notify the users of each due entry with the formatted time and mark them sent', async () => {
    const second = due({
      timetableId: 2,
      title: 'Finals',
      start: new Date('2026-11-20T12:09:00Z'),
      userIds: [7],
    })
    findDue.mockResolvedValue([due({}), second])

    await createReminder().runNow()

    expect(notify).toHaveBeenNthCalledWith(
      1,
      [5, 6],
      NotificationKey.TIMETABLE_REMINDER,
      { title: 'Opening', time: '13:05' },
    )
    expect(notify).toHaveBeenNthCalledWith(
      2,
      [7],
      NotificationKey.TIMETABLE_REMINDER,
      { title: 'Finals', time: '13:09' },
    )
    expect(markSent).toHaveBeenCalledWith(
      1,
      new Date('2026-11-20T12:05:00Z'),
      [5, 6],
    )
    expect(markSent).toHaveBeenCalledWith(2, second.start, [7])
  })

  it('should log and continue when notify fails', async () => {
    findDue.mockResolvedValue([due({}), due({ timetableId: 2 })])
    notify.mockRejectedValueOnce(new Error('push down'))

    await expect(createReminder().runNow()).resolves.toBeUndefined()

    expect(log.error).toHaveBeenCalledOnce()
    expect(notify).toHaveBeenCalledTimes(2)
    expect(markSent).toHaveBeenCalledExactlyOnceWith(
      2,
      expect.any(Date),
      expect.any(Array),
    )
  })

  it('should leave an entry unsent when its notification could not be stored', async () => {
    findDue.mockResolvedValue([due({}), due({ timetableId: 2 })])
    notify.mockResolvedValueOnce(false)

    await createReminder().runNow()

    expect(notify).toHaveBeenCalledTimes(2)
    expect(markSent).toHaveBeenCalledExactlyOnceWith(
      2,
      expect.any(Date),
      expect.any(Array),
    )
  })

  it('should log when the lookup fails', async () => {
    findDue.mockRejectedValue(new Error('db down'))

    await expect(createReminder().runNow()).resolves.toBeUndefined()

    expect(log.error).toHaveBeenCalledOnce()
  })

  it('should poll every minute until stopped', async () => {
    const reminder = createReminder()
    reminder.start()
    reminder.start()
    await vi.advanceTimersByTimeAsync(120_000)
    expect(findDue).toHaveBeenCalledTimes(2)

    await reminder.stop()
    await vi.advanceTimersByTimeAsync(120_000)
    expect(findDue).toHaveBeenCalledTimes(2)
  })

  describe('tournament starts', () => {
    it('reminds the setters and the team members', async () => {
      findDueTournaments.mockResolvedValue([dueTournament({})])

      await createReminder().runNow()

      expect(findDueTournaments).toHaveBeenCalledExactlyOnceWith(
        now,
        REMINDER_LEAD_MINUTES,
      )
      expect(notify).toHaveBeenCalledExactlyOnceWith(
        [5, 9],
        NotificationKey.TOURNAMENT_REMINDER,
        { title: 'LAN Cup', time: '13:08', tournamentId: 3 },
      )
      expect(markSentTournament).toHaveBeenCalledExactlyOnceWith(
        3,
        new Date('2026-11-20T12:08:00Z'),
        [5, 9],
      )
    })

    it('reminds of the tournaments when no entry is due', async () => {
      findDue.mockResolvedValue([])
      findDueTournaments.mockResolvedValue([dueTournament({})])

      await createReminder().runNow()

      expect(notify).toHaveBeenCalledOnce()
    })

    it('leaves a tournament unsent when its notification could not be stored', async () => {
      findDueTournaments.mockResolvedValue([
        dueTournament({}),
        dueTournament({ tournamentId: 4 }),
      ])
      notify.mockResolvedValueOnce(false)

      await createReminder().runNow()

      expect(markSentTournament).toHaveBeenCalledExactlyOnceWith(
        4,
        expect.any(Date),
        expect.any(Array),
      )
    })

    it('reminds of the tournaments when the entries fail', async () => {
      findDue.mockRejectedValue(new Error('db down'))
      findDueTournaments.mockResolvedValue([dueTournament({})])

      await createReminder().runNow()

      expect(log.error).toHaveBeenCalledOnce()
      expect(notify).toHaveBeenCalledOnce()
    })

    it('does not remind when the setting is off', async () => {
      showTournaments.mockResolvedValue(false)
      findDueTournaments.mockResolvedValue([dueTournament({})])

      await createReminder().runNow()

      expect(findDueTournaments).not.toHaveBeenCalled()
      expect(notify).not.toHaveBeenCalled()
    })
  })
})

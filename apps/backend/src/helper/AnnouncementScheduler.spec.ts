import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AnnouncementTargetKind } from '@repo/shared/src/api/general/announcements/announcementTargets.schema'
import sendAnnouncement from '../services/announcements/sendAnnouncement'
import type {
  DueScheduledAnnouncement,
  DueScheduledEntry,
} from '../db/repository/ScheduledAnnouncements'
import AnnouncementScheduler, {
  ANNOUNCEMENT_LATE_GRACE_MS,
} from './AnnouncementScheduler'

const now = new Date('2026-11-20T12:00:00Z')
const due = (overrides: Partial<DueScheduledEntry>): DueScheduledEntry => ({
  id: 1,
  sendAt: new Date(now.getTime() - 60_000),
  message: 'Doors close',
  takeoverSeconds: null,
  targets: [],
  createdBy: 8,
  ...overrides,
})

const findDue = vi.fn<(now: Date) => Promise<DueScheduledEntry[]>>()
const send =
  vi.fn<
    (entry: {
      message: string
      targets: DueScheduledAnnouncement['targets']
      scheduledId: number
      authorId: number | null
      dueBy: Date
      repeat: DueScheduledAnnouncement['repeat']
    }) => Promise<boolean>
  >()
const skipLate = vi.fn<(entry: { sendAt: Date }) => Promise<boolean>>()
const log = { error: vi.fn() }

const createScheduler = () =>
  new AnnouncementScheduler({
    repository: { findDue },
    send,
    skipLate,
    now: () => now,
    log,
  })

describe('AnnouncementScheduler', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
    findDue.mockReset().mockResolvedValue([])
    send.mockReset().mockResolvedValue(true)
    skipLate.mockReset().mockResolvedValue(true)
    log.error.mockReset()
  })

  afterEach(() => {
    vi.clearAllTimers()
    vi.useRealTimers()
  })

  it('should look for the entries due now', async () => {
    await createScheduler().runNow()

    expect(findDue).toHaveBeenCalledExactlyOnceWith(now)
    expect(send).not.toHaveBeenCalled()
  })

  it('should send each due entry with its id', async () => {
    const targets = [{ kind: AnnouncementTargetKind.USER, id: 3 }]
    findDue.mockResolvedValue([
      due({ id: 1 }),
      due({ id: 2, message: 'Finals', targets, takeoverSeconds: 90 }),
    ])

    await createScheduler().runNow()

    expect(send).toHaveBeenNthCalledWith(1, {
      message: 'Doors close',
      targets: [],
      takeoverSeconds: null,
      scheduledId: 1,
      authorId: 8,
      dueBy: now,
    })
    expect(send).toHaveBeenNthCalledWith(2, {
      message: 'Finals',
      targets,
      takeoverSeconds: 90,
      scheduledId: 2,
      authorId: 8,
      dueBy: now,
    })
  })

  it('should resolve a seating table target when the entry is due', async () => {
    const targets = [{ kind: AnnouncementTargetKind.SEATING_TABLE, id: 5 }]
    const resolveRecipients = vi
      .fn<(targets: DueScheduledAnnouncement['targets']) => Promise<number[]>>()
      .mockResolvedValue([7])
    const announceWithId = vi.fn().mockResolvedValue({ outcome: 'sent', id: 1 })
    // The seats can change until the entry is due, so the table is read at the run and not before.
    send.mockImplementation(async (entry) => {
      const result = await sendAnnouncement(
        {
          notifier: { announceWithId },
          scheduled: { resolveRecipients, settleUnchanged: vi.fn() },
          settings: { findAll: vi.fn() },
          publish: vi.fn(),
          log: { warn: vi.fn() },
          postToChat: vi.fn(),
          enqueueWebhooks: vi.fn(),
          wakeWebhooks: vi.fn(),
        },
        entry,
      )
      return result.outcome === 'sent'
    })
    findDue.mockResolvedValue([due({ id: 1, message: 'Tisch', targets })])

    await createScheduler().runNow()

    expect(resolveRecipients).toHaveBeenCalledExactlyOnceWith(targets)
    expect(announceWithId).toHaveBeenCalledExactlyOnceWith(
      'Tisch',
      [7],
      expect.objectContaining({ id: 1 }),
    )
  })

  it('should hand the repeat of a due entry on to the send', async () => {
    const repeat = {
      sendAt: new Date('2026-11-20T11:59:00Z'),
      anchorAt: new Date('2026-11-20T11:59:00Z'),
      everyHours: 6,
      until: null,
    }
    findDue.mockResolvedValue([due({ id: 1, repeat })])

    await createScheduler().runNow()

    expect(send).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ scheduledId: 1, repeat }),
    )
  })

  it('should skip an entry later than the grace instead of sending it', async () => {
    const tooLate = new Date(now.getTime() - ANNOUNCEMENT_LATE_GRACE_MS - 1)
    findDue.mockResolvedValue([
      due({ id: 1, sendAt: tooLate }),
      due({
        id: 2,
        sendAt: new Date(now.getTime() - ANNOUNCEMENT_LATE_GRACE_MS),
      }),
    ])

    await createScheduler().runNow()

    expect(skipLate).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ scheduledId: 1, sendAt: tooLate, dueBy: now }),
    )
    expect(send).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ scheduledId: 2 }),
    )
  })

  it('should go on with the others when a skip rejects, and log it', async () => {
    findDue.mockResolvedValue([
      due({ id: 1, sendAt: new Date('2026-11-20T08:00:00Z') }),
      due({ id: 2 }),
    ])
    skipLate.mockRejectedValueOnce(new Error('boom'))

    await createScheduler().runNow()

    expect(send).toHaveBeenCalledOnce()
    expect(log.error).toHaveBeenCalledOnce()
  })

  it('should send the others when one rejects, and log it', async () => {
    findDue.mockResolvedValue([due({ id: 1 }), due({ id: 2 })])
    send.mockRejectedValueOnce(new Error('boom'))

    await createScheduler().runNow()

    expect(send).toHaveBeenCalledTimes(2)
    expect(log.error).toHaveBeenCalledOnce()
  })

  it('should leave an entry that could not be stored for the next run', async () => {
    findDue.mockResolvedValue([due({ id: 1 }), due({ id: 2 })])
    send.mockResolvedValueOnce(false)

    await createScheduler().runNow()

    expect(send).toHaveBeenCalledTimes(2)
    expect(log.error).not.toHaveBeenCalled()
  })

  it('should log a failing lookup and not reject', async () => {
    findDue.mockRejectedValue(new Error('down'))

    await expect(createScheduler().runNow()).resolves.toBeUndefined()

    expect(log.error).toHaveBeenCalledOnce()
  })

  it('should run once when called twice in parallel', async () => {
    findDue.mockResolvedValue([due({ id: 1 })])

    const scheduler = createScheduler()
    await Promise.all([scheduler.runNow(), scheduler.runNow()])

    expect(findDue).toHaveBeenCalledOnce()
    expect(send).toHaveBeenCalledOnce()
  })

  it('should run every minute once started, and no more once stopped', async () => {
    const scheduler = createScheduler()
    scheduler.start()
    scheduler.start()

    await vi.advanceTimersByTimeAsync(60_000)
    expect(findDue).toHaveBeenCalledOnce()

    await scheduler.stop()
    await vi.advanceTimersByTimeAsync(120_000)
    expect(findDue).toHaveBeenCalledOnce()
  })

  it('should wait for a running pass when stopped', async () => {
    let finish: ((entries: DueScheduledEntry[]) => void) | undefined
    findDue.mockReturnValue(
      new Promise((resolve) => {
        finish = resolve
      }),
    )
    const scheduler = createScheduler()
    void scheduler.runNow()

    let isStopped = false
    const stopping = scheduler.stop().then(() => {
      isStopped = true
    })
    await Promise.resolve()
    expect(isStopped).toBe(false)

    finish?.([])
    await stopping
    expect(isStopped).toBe(true)
  })
})

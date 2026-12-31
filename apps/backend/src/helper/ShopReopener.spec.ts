import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import ShopReopener, {
  SHOP_REOPENER_MAX_DELAY_MS,
  SHOP_REOPENER_RETRY_MAX_MS,
  SHOP_REOPENER_RETRY_MS,
} from './ShopReopener'
import type Notifier from '../services/notifications/Notifier'
import { NotificationKey } from '../services/notifications/messages'

const START = new Date('2026-11-20T12:00:00.000Z')
const minutes = (count: number) => count * 60_000

// Mirrors the repository, so the specs see the state the database would keep; change is atomic like its UPDATE
const setup = (initial: Record<string, string> = {}) => {
  const values = new Map<string, string>([
    ['shopClosed', 'false'],
    ['shopClosedReason', ''],
    ['shopReopensAt', ''],
    ['shopOpeningHours', ''],
    ['shopOpenNotifiedAt', ''],
    ['timeZone', 'UTC'],
    ...Object.entries(initial),
  ])
  const settings = {
    findAll: vi.fn(() =>
      Promise.resolve([...values].map(([name, value]) => ({ name, value }))),
    ),
    update: vi.fn((name: string, value: string) => {
      values.set(name, value)
      return Promise.resolve()
    }),
    change: vi.fn((name: string, value: string) => {
      const isChanged = values.get(name) !== value
      values.set(name, value)
      return Promise.resolve(isChanged)
    }),
  }
  const notify = vi.fn<Notifier['notify']>().mockResolvedValue(true)
  const publish = vi.fn<(topics: LiveUpdateTopic[]) => void>()
  const log = { error: vi.fn(), info: vi.fn() }
  const reopener = new ShopReopener({
    settings,
    findRecipientIds: () => Promise.resolve([4, 5]),
    notifier: { notify },
    publish,
    log,
  })
  return { values, settings, notify, publish, log, reopener }
}

describe('ShopReopener', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(START)
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('reopens at shopReopensAt and clears the reason', async () => {
    const { values, notify, publish, reopener } = setup({
      shopClosed: 'true',
      shopClosedReason: 'Fryer broken',
      shopReopensAt: new Date(START.getTime() + minutes(30)).toISOString(),
    })
    await reopener.start()

    await vi.advanceTimersByTimeAsync(minutes(30))
    await reopener.stop()

    expect(values.get('shopClosed')).toBe('false')
    expect(values.get('shopClosedReason')).toBe('')
    expect(values.get('shopReopensAt')).toBe('')
    expect(publish).toHaveBeenCalledWith([
      LiveUpdateTopic.ORDERS,
      LiveUpdateTopic.SETTINGS,
    ])
    expect(notify).toHaveBeenCalledExactlyOnceWith(
      [4, 5],
      NotificationKey.SHOP_REOPENED,
    )
  })

  it('reopens on start when the time has passed', async () => {
    const { values, notify, reopener } = setup({
      shopClosed: 'true',
      shopClosedReason: 'Fryer broken',
      shopReopensAt: new Date(START.getTime() - minutes(5)).toISOString(),
    })

    await reopener.start()
    await reopener.stop()

    expect(values.get('shopClosed')).toBe('false')
    expect(values.get('shopReopensAt')).toBe('')
    expect(notify).toHaveBeenCalledOnce()
  })

  it('keeps a closed switch without a time closed', async () => {
    const { values, notify, reopener } = setup({ shopClosed: 'true' })

    await reopener.start()
    await vi.advanceTimersByTimeAsync(SHOP_REOPENER_MAX_DELAY_MS * 2)
    await reopener.stop()

    expect(values.get('shopClosed')).toBe('true')
    expect(notify).not.toHaveBeenCalled()
  })

  it('notifies at a window start', async () => {
    const { notify, reopener } = setup({ shopOpeningHours: '12:30-14:00' })
    await reopener.start()
    expect(notify).not.toHaveBeenCalled()

    await vi.advanceTimersByTimeAsync(minutes(30))
    await reopener.stop()

    expect(notify).toHaveBeenCalledExactlyOnceWith(
      [4, 5],
      NotificationKey.SHOP_REOPENED,
    )
  })

  it('does not announce a window start again after a restart inside the grace', async () => {
    const { notify, reopener } = setup({
      shopOpeningHours: '11:58-14:00',
      // the counter closed the shop at the window start and reopened it a minute later
      shopOpenNotifiedAt: new Date(START.getTime() - 60_000).toISOString(),
    })

    await reopener.start()
    await reopener.stop()

    expect(notify).not.toHaveBeenCalled()
  })

  it('does not notify at a window start that adjoins the previous window', async () => {
    const { notify, reopener } = setup({
      shopOpeningHours: '12:30-13:00,13:00-14:00',
    })
    await reopener.start()

    await vi.advanceTimersByTimeAsync(minutes(90))
    await reopener.stop()

    expect(notify).toHaveBeenCalledExactlyOnceWith(
      [4, 5],
      NotificationKey.SHOP_REOPENED,
    )
  })

  it('does not notify at midnight between two adjoining windows', async () => {
    const { notify, reopener } = setup({
      shopOpeningHours: '18:00-00:00,00:00-02:00',
    })
    await reopener.start()

    await vi.advanceTimersByTimeAsync(minutes(12 * 60 + 30))
    await reopener.stop()

    expect(notify).toHaveBeenCalledExactlyOnceWith(
      [4, 5],
      NotificationKey.SHOP_REOPENED,
    )
  })

  it('does not notify at a window start while the switch is on', async () => {
    const { notify, reopener } = setup({
      shopOpeningHours: '12:30-14:00',
      shopClosed: 'true',
    })
    await reopener.start()

    await vi.advanceTimersByTimeAsync(minutes(60))
    await reopener.stop()

    expect(notify).not.toHaveBeenCalled()
  })

  it('clears the switch silently when the hours still keep the shop closed', async () => {
    const { values, notify, reopener } = setup({
      shopClosed: 'true',
      shopOpeningHours: '18:00-20:00',
      shopReopensAt: new Date(START.getTime() - minutes(1)).toISOString(),
    })

    await reopener.start()
    await reopener.stop()

    expect(values.get('shopClosed')).toBe('false')
    expect(notify).not.toHaveBeenCalled()
  })

  it('notifies once when the timer and the switch reopen together', async () => {
    const { values, settings, notify, reopener } = setup({
      shopClosed: 'true',
      shopReopensAt: new Date(START.getTime() - 1000).toISOString(),
    })

    // the counter's route switches off like this, the timer through reopen
    const route = async () => {
      const isReopened = await settings.change('shopClosed', 'false')
      if (isReopened) {
        await reopener.announceReopening(START, START)
      }
    }
    await Promise.all([reopener.reopen(START), route(), reopener.reopen(START)])

    expect(values.get('shopClosed')).toBe('false')
    expect(notify).toHaveBeenCalledOnce()
  })

  it('announces one reopening moment once', async () => {
    const { notify, reopener } = setup()

    await reopener.announceReopening(START, START)
    await reopener.announceReopening(new Date(START.getTime() + 400), START)

    expect(notify).toHaveBeenCalledOnce()
  })

  it('announces nothing while the shop is closed', async () => {
    const { notify, reopener } = setup({ shopClosed: 'true' })

    await reopener.announceReopening(START, START)

    expect(notify).not.toHaveBeenCalled()
  })

  it('arms nothing before it is started', async () => {
    const { reopener } = setup({ shopOpeningHours: '12:30-14:00' })

    await reopener.rearm()

    expect(vi.getTimerCount()).toBe(0)
  })

  it('follows a new window after rearm', async () => {
    const { values, notify, reopener } = setup()
    await reopener.start()
    expect(vi.getTimerCount()).toBe(1)

    values.set('shopOpeningHours', '12:10-14:00')
    await reopener.rearm()
    await vi.advanceTimersByTimeAsync(minutes(10))
    await reopener.stop()

    expect(notify).toHaveBeenCalledOnce()
  })

  it('arms again after a day without notifying', async () => {
    const { notify, settings, reopener } = setup()
    await reopener.start()
    const reads = settings.findAll.mock.calls.length

    await vi.advanceTimersByTimeAsync(SHOP_REOPENER_MAX_DELAY_MS)
    await reopener.stop()

    expect(settings.findAll.mock.calls.length).toBeGreaterThan(reads)
    expect(notify).not.toHaveBeenCalled()
  })

  it('logs a failure instead of rejecting', async () => {
    const { settings, log, reopener } = setup()
    settings.findAll.mockRejectedValue(new Error('db down'))

    await reopener.reopen(START)
    await reopener.rearm()

    expect(log.error).toHaveBeenCalledTimes(1)
  })

  it('tries again after a failed rearm', async () => {
    const { values, settings, notify, log, reopener } = setup({
      shopClosed: 'true',
      shopReopensAt: new Date(START.getTime() + minutes(30)).toISOString(),
    })
    settings.findAll.mockRejectedValue(new Error('db down'))
    await reopener.start()
    // the failed reopening and the failed rearm are one streak, logged once
    expect(log.error).toHaveBeenCalledOnce()
    expect(vi.getTimerCount()).toBe(1)

    // the database is back before the retry, which comes after the first delay, as the failed reopening and rearm of
    // one tick count once, and arms the timer for the reopening time
    settings.findAll.mockImplementation(() =>
      Promise.resolve([...values].map(([name, value]) => ({ name, value }))),
    )
    await vi.advanceTimersByTimeAsync(SHOP_REOPENER_RETRY_MS)
    expect(values.get('shopClosed')).toBe('true')
    expect(log.info).toHaveBeenCalledOnce()

    await vi.advanceTimersByTimeAsync(minutes(30))
    await reopener.stop()

    expect(values.get('shopClosed')).toBe('false')
    expect(notify).toHaveBeenCalledOnce()
  })

  it('doubles the delay per try while the database stays down', async () => {
    const { settings, reopener } = setup()
    settings.findAll.mockRejectedValue(new Error('db down'))
    await reopener.start()
    // each tick reads the settings twice, in its reopening and in its rearm
    expect(settings.findAll).toHaveBeenCalledTimes(2)

    await vi.advanceTimersByTimeAsync(SHOP_REOPENER_RETRY_MS)
    expect(settings.findAll).toHaveBeenCalledTimes(4)
    await vi.advanceTimersByTimeAsync(SHOP_REOPENER_RETRY_MS * 2 - 1)
    expect(settings.findAll).toHaveBeenCalledTimes(4)
    await vi.advanceTimersByTimeAsync(1)
    expect(settings.findAll).toHaveBeenCalledTimes(6)
    await vi.advanceTimersByTimeAsync(SHOP_REOPENER_RETRY_MS * 4)
    await reopener.stop()

    expect(settings.findAll).toHaveBeenCalledTimes(8)
  })

  it('backs off while reopening a due switch keeps failing, and logs the streak once', async () => {
    const { values, settings, notify, log, reopener } = setup({
      shopClosed: 'true',
      shopReopensAt: new Date(START.getTime() - minutes(1)).toISOString(),
    })
    const changeSetting = settings.change.getMockImplementation()
    settings.change.mockRejectedValue(new Error('db down'))
    await reopener.start()
    expect(settings.change).toHaveBeenCalledOnce()

    // the switch is still due, which once armed the timer for every second
    await vi.advanceTimersByTimeAsync(SHOP_REOPENER_RETRY_MS - 1)
    expect(settings.change).toHaveBeenCalledOnce()
    await vi.advanceTimersByTimeAsync(1)
    expect(settings.change).toHaveBeenCalledTimes(2)
    await vi.advanceTimersByTimeAsync(SHOP_REOPENER_RETRY_MS * 2)
    expect(settings.change).toHaveBeenCalledTimes(3)

    // the delay doubles up to its cap and stays there
    await vi.advanceTimersByTimeAsync(minutes(60))
    const tries = settings.change.mock.calls.length
    await vi.advanceTimersByTimeAsync(SHOP_REOPENER_RETRY_MAX_MS)
    expect(settings.change).toHaveBeenCalledTimes(tries + 1)
    expect(tries).toBeLessThan(20)
    expect(log.error).toHaveBeenCalledOnce()

    if (changeSetting) {
      settings.change.mockImplementation(changeSetting)
    }
    await vi.advanceTimersByTimeAsync(SHOP_REOPENER_RETRY_MAX_MS)
    await reopener.stop()

    expect(values.get('shopClosed')).toBe('false')
    expect(notify).toHaveBeenCalledOnce()
    expect(log.error).toHaveBeenCalledOnce()
    expect(log.info).toHaveBeenCalledExactlyOnceWith(
      { failures: tries + 1 },
      'The shop timer works again',
    )
  })

  it('logs a new streak after the reopening worked again', async () => {
    const { settings, log, reopener } = setup()
    settings.findAll.mockRejectedValueOnce(new Error('db down'))
    await reopener.start()
    await vi.advanceTimersByTimeAsync(SHOP_REOPENER_RETRY_MS)

    settings.findAll.mockRejectedValueOnce(new Error('db down again'))
    await reopener.reopen(START)
    await reopener.stop()

    expect(log.error).toHaveBeenCalledTimes(2)
    expect(log.info).toHaveBeenCalledOnce()
  })

  it('arms no retry once stopped', async () => {
    const { settings, reopener } = setup()
    settings.findAll.mockRejectedValue(new Error('db down'))
    await reopener.start()

    await reopener.stop()

    expect(vi.getTimerCount()).toBe(0)
  })

  it('stops the timer', async () => {
    const { reopener } = setup({ shopOpeningHours: '12:30-14:00' })
    await reopener.start()

    await reopener.stop()

    expect(vi.getTimerCount()).toBe(0)
  })
})

import { describe, expect, it, vi } from 'vitest'
import type { FastifyBaseLogger } from 'fastify'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import Notifier, { type PushSender } from './Notifier'
import { NotificationKey } from './messages'

const NOW = new Date('2026-11-20T12:00:00.000Z')

const setup = (push: PushSender | null = null) => {
  const create = vi.fn().mockResolvedValue({ id: 1 })
  const findValue = vi.fn().mockResolvedValue('en')
  const publish = vi.fn()
  const log = { error: vi.fn(), warn: vi.fn() }
  const notifier = new Notifier({
    announcements: { create },
    settings: { findValue },
    publish,
    push,
    log: log as unknown as FastifyBaseLogger,
    now: () => NOW,
  })
  return { notifier, create, findValue, publish, log }
}

describe('Notifier', () => {
  it('creates one targeted announcement for the distinct recipients', async () => {
    const { notifier, create, publish } = setup()

    await notifier.notify([3, 3, 5], NotificationKey.ORDER_READY, { order: 1 })

    expect(create).toHaveBeenCalledTimes(1)
    expect(create).toHaveBeenCalledWith(
      { message: 'Your order #1 is ready for pickup.', createdAt: NOW },
      [3, 5],
    )
    expect(publish).toHaveBeenCalledWith([LiveUpdateTopic.ANNOUNCEMENTS])
  })

  it('does not notify the acting user', async () => {
    const { notifier, create } = setup()

    await notifier.notify([3, 5], NotificationKey.ORDER_READY, {}, 3)

    expect(create).toHaveBeenCalledWith(expect.anything(), [5])
  })

  it('skips null and empty recipients', async () => {
    const { notifier, create, publish } = setup()

    await notifier.notify([null], NotificationKey.ORDER_READY)
    await notifier.notify([], NotificationKey.ORDER_READY)

    expect(create).not.toHaveBeenCalled()
    expect(publish).not.toHaveBeenCalled()
  })

  it('logs instead of throwing and resolves false', async () => {
    const { notifier, create, log } = setup()
    create.mockRejectedValue(new Error('db down'))

    await expect(
      notifier.notify([3], NotificationKey.ORDER_READY),
    ).resolves.toBe(false)

    expect(log.error).toHaveBeenCalledTimes(1)
  })

  it('resolves before the push settles', async () => {
    const send = vi.fn().mockReturnValue(new Promise<void>(() => undefined))
    const { notifier } = setup({ send })

    await notifier.notify([3], NotificationKey.ORDER_READY, { order: 2 })

    expect(send).toHaveBeenCalledWith(
      [3],
      'Your order #2 is ready for pickup.',
      '/general/orders',
    )
  })

  it('pushes the page the notification is about', async () => {
    const send = vi.fn().mockResolvedValue(undefined)
    const { notifier } = setup({ send })

    await notifier.notify([3], NotificationKey.FOOD_RUN_ARRIVED, {
      title: 'Pizza',
      foodRunId: 4,
    })

    expect(send).toHaveBeenCalledWith(
      [3],
      'The food of "Pizza" is here!',
      '/general/food-runs/4',
    )
  })

  it('logs a failed push as a warning', async () => {
    const send = vi.fn().mockRejectedValue(new Error('gone'))
    const { notifier, log } = setup({ send })

    await notifier.notify([3], NotificationKey.ORDER_READY)
    await new Promise((resolve) => setImmediate(resolve))

    expect(log.warn).toHaveBeenCalledTimes(1)
    expect(log.error).not.toHaveBeenCalled()
  })

  it('logs a push that throws right away as a warning', async () => {
    const send = vi.fn().mockImplementation(() => {
      throw new Error('bad subscription')
    })
    const { notifier, publish, log } = setup({ send })

    await notifier.notify([3], NotificationKey.ORDER_READY)

    expect(publish).toHaveBeenCalledWith([LiveUpdateTopic.ANNOUNCEMENTS])
    expect(log.warn).toHaveBeenCalledTimes(1)
    expect(log.error).not.toHaveBeenCalled()
  })

  it('publishes and pushes nothing when create returns null', async () => {
    const send = vi.fn().mockResolvedValue(undefined)
    const { notifier, create, publish } = setup({ send })
    create.mockResolvedValue(null)

    await notifier.notify([3], NotificationKey.ORDER_READY)

    expect(publish).not.toHaveBeenCalled()
    expect(send).not.toHaveBeenCalled()
  })

  it('writes the text in the language of the party', async () => {
    const { notifier, create, findValue } = setup()
    findValue.mockResolvedValue('de')

    await notifier.notify([3], NotificationKey.SEAT_ASSIGNED, { seat: 'A1' })

    expect(findValue).toHaveBeenCalledWith('language')
    expect(create).toHaveBeenCalledWith(
      { message: 'Dir wurde der Platz A1 zugewiesen.', createdAt: NOW },
      [3],
    )
  })
})

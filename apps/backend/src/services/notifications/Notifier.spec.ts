import { describe, expect, it, vi } from 'vitest'
import type { FastifyBaseLogger } from 'fastify'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import {
  NotificationArea,
  QuietHoursMode,
} from '@repo/shared/src/api/notificationAreas'
import Notifier, { type PushSender } from './Notifier'
import { NotificationKey } from './messages'

const NOW = new Date('2026-11-20T12:00:00.000Z')

const setup = (push: PushSender | null = null, now: Date = NOW) => {
  const create = vi.fn().mockResolvedValue({ id: 1 })
  const settingValues: Record<string, string> = {
    language: 'en',
    timeZone: 'Europe/Berlin',
    quietHoursStart: '01:00',
    quietHoursEnd: '09:00',
  }
  const findValue = vi.fn((name: string): Promise<string | null> =>
    Promise.resolve(settingValues[name] ?? null),
  )
  const findByUserIds = vi.fn().mockResolvedValue(new Map())
  const activeUserIds = vi.fn().mockResolvedValue([1, 2, 3])
  const publish = vi.fn()
  const log = { error: vi.fn(), warn: vi.fn() }
  const notifier = new Notifier({
    announcements: { create },
    settings: { findValue },
    preferences: { findByUserIds },
    activeUserIds,
    publish,
    push,
    log: log as unknown as FastifyBaseLogger,
    now: () => now,
  })
  return {
    notifier,
    create,
    findValue,
    findByUserIds,
    activeUserIds,
    publish,
    log,
  }
}

describe('Notifier', () => {
  it('creates one targeted announcement for the distinct recipients', async () => {
    const { notifier, create, publish } = setup()

    await notifier.notify([3, 3, 5], NotificationKey.ORDER_READY, { order: 1 })

    expect(create).toHaveBeenCalledTimes(1)
    expect(create).toHaveBeenCalledWith(
      { message: 'Your order #1 is ready for pickup.', createdAt: NOW },
      [3, 5],
      [],
    )
    expect(publish).toHaveBeenCalledWith([LiveUpdateTopic.ANNOUNCEMENTS])
  })

  it('does not notify the acting user', async () => {
    const { notifier, create } = setup()

    await notifier.notify([3, 5], NotificationKey.ORDER_READY, {}, 3)

    expect(create).toHaveBeenCalledWith(expect.anything(), [5], [])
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
    findValue.mockImplementation((name: string) =>
      Promise.resolve(name === 'language' ? 'de' : null),
    )

    await notifier.notify([3], NotificationKey.SEAT_ASSIGNED, { seat: 'A1' })

    expect(findValue).toHaveBeenCalledWith('language')
    expect(create).toHaveBeenCalledWith(
      { message: 'Dir wurde der Platz A1 zugewiesen.', createdAt: NOW },
      [3],
      [],
    )
  })

  describe('announceWithId', () => {
    it('tells the id of the announcement it created', async () => {
      const { notifier, create } = setup()
      create.mockResolvedValue({ id: 42 })

      await expect(notifier.announceWithId('x', null)).resolves.toEqual({
        outcome: 'sent',
        id: 42,
      })
    })

    it('tells a gone recipient from nobody to send to', async () => {
      const { notifier, create } = setup()
      create.mockResolvedValue(null)

      await expect(notifier.announceWithId('x', [1])).resolves.toEqual({
        outcome: 'recipientGone',
        id: null,
      })
      await expect(notifier.announceWithId('x', [])).resolves.toEqual({
        outcome: 'nobody',
        id: null,
      })
    })

    it('tells a storage failure from a gone recipient', async () => {
      const { notifier, create } = setup()
      create.mockRejectedValue(new Error('db down'))

      await expect(notifier.announceWithId('x', [1])).resolves.toEqual({
        outcome: 'failed',
        id: null,
      })
    })
  })

  describe('announceWithId', () => {
    const NIGHT = new Date('2026-11-20T02:00:00.000Z')
    const preferences = (
      mutedAreas: NotificationArea[],
      quietHoursMode: QuietHoursMode,
    ) => ({
      mutedAreas,
      quietHoursMode,
      quietHoursStart: null,
      quietHoursEnd: null,
      doNotDisturbUntil: null,
    })
    const mutedAndNight = new Map([
      [2, preferences([NotificationArea.ANNOUNCEMENTS], QuietHoursMode.OFF)],
      [3, preferences([], QuietHoursMode.DEFAULT)],
      [1, preferences([], QuietHoursMode.OFF)],
    ])

    it('stores it for the targets, silent for the muted and the night ones, and pushes the rest', async () => {
      const send = vi.fn().mockResolvedValue(undefined)
      const { notifier, create, findByUserIds, publish } = setup(
        { send },
        NIGHT,
      )
      findByUserIds.mockResolvedValue(mutedAndNight)

      await expect(
        notifier.announceWithId('Doors close', [1, 2, 3]),
      ).resolves.toEqual({ outcome: 'sent', id: 1 })

      expect(create).toHaveBeenCalledWith(
        { message: 'Doors close', createdAt: NIGHT },
        [1, 2, 3],
        [2, 3],
      )
      expect(send).toHaveBeenCalledWith([1], 'Doors close', '/')
      expect(publish).toHaveBeenCalledWith([LiveUpdateTopic.ANNOUNCEMENTS])
    })

    it('stores a public one without recipients and pushes the active users who are not silent', async () => {
      const send = vi.fn().mockResolvedValue(undefined)
      const { notifier, create, findByUserIds, publish } = setup(
        { send },
        NIGHT,
      )
      findByUserIds.mockResolvedValue(mutedAndNight)

      await expect(
        notifier.announceWithId('Doors close', null),
      ).resolves.toEqual({ outcome: 'sent', id: 1 })

      expect(findByUserIds).toHaveBeenCalledWith([1, 2, 3])
      expect(create).toHaveBeenCalledWith(
        { message: 'Doors close', createdAt: NIGHT },
        [],
        [],
      )
      expect(send).toHaveBeenCalledWith([1], 'Doors close', '/')
      expect(publish).toHaveBeenCalledWith([LiveUpdateTopic.ANNOUNCEMENTS])
    })

    it('ends the takeover of a public one the seconds after its creation', async () => {
      const { notifier, create } = setup(null, NIGHT)

      await notifier.announceWithId('Doors close', null, undefined, 120)

      expect(create).toHaveBeenCalledWith(
        {
          message: 'Doors close',
          createdAt: NIGHT,
          takeoverUntil: new Date(NIGHT.getTime() + 120_000),
        },
        [],
        [],
      )
    })

    it('ignores the takeover seconds of a targeted one', async () => {
      const { notifier, create } = setup(null, NIGHT)

      await notifier.announceWithId('Doors close', [1], undefined, 120)

      expect(create).toHaveBeenCalledWith(
        { message: 'Doors close', createdAt: NIGHT },
        [1],
        [1],
      )
    })

    it('never makes an empty target public', async () => {
      const send = vi.fn().mockResolvedValue(undefined)
      const { notifier, create, publish } = setup({ send })

      await expect(notifier.announceWithId('x', [])).resolves.toEqual({
        outcome: 'nobody',
        id: null,
      })

      expect(create).not.toHaveBeenCalled()
      expect(publish).not.toHaveBeenCalled()
      expect(send).not.toHaveBeenCalled()
    })

    it('reports recipientGone and publishes and pushes nothing when the recipients are gone', async () => {
      const send = vi.fn().mockResolvedValue(undefined)
      const { notifier, create, publish } = setup({ send })
      create.mockResolvedValue(null)

      await expect(notifier.announceWithId('x', [1])).resolves.toEqual({
        outcome: 'recipientGone',
        id: null,
      })

      expect(publish).not.toHaveBeenCalled()
      expect(send).not.toHaveBeenCalled()
    })

    it('passes the scheduled entry on to create', async () => {
      const { notifier, create } = setup()

      await notifier.announceWithId('x', [1], {
        id: 7,
        message: 'x',
        targets: [],
      })

      expect(create).toHaveBeenCalledWith(expect.anything(), [1], [], {
        id: 7,
        message: 'x',
        targets: [],
      })
    })

    it('reports sent when a scheduled announcement was sent by another run or its recipients are gone', async () => {
      const send = vi.fn().mockResolvedValue(undefined)
      const { notifier, create, publish } = setup({ send })
      create.mockResolvedValue(null)

      await expect(
        notifier.announceWithId('x', [1], { id: 7, message: 'x', targets: [] }),
      ).resolves.toEqual({
        outcome: 'sent',
        id: null,
      })

      expect(publish).not.toHaveBeenCalled()
      expect(send).not.toHaveBeenCalled()
    })

    it('reports failed and logs when it cannot be stored', async () => {
      const { notifier, create, log } = setup()
      create.mockRejectedValue(new Error('db down'))

      await expect(notifier.announceWithId('x', [1])).resolves.toEqual({
        outcome: 'failed',
        id: null,
      })

      expect(log.error).toHaveBeenCalledTimes(1)
    })
  })

  describe('loud and silent', () => {
    const NIGHT = new Date('2026-11-20T02:00:00.000Z')
    const preferences = (
      mutedAreas: NotificationArea[],
      quietHoursMode: QuietHoursMode,
    ) => ({
      mutedAreas,
      quietHoursMode,
      quietHoursStart: null,
      quietHoursEnd: null,
      doNotDisturbUntil: null,
    })

    it('keeps the muted and the night ones silent and pushes the rest', async () => {
      const send = vi.fn().mockResolvedValue(undefined)
      const { notifier, create, findByUserIds } = setup({ send }, NIGHT)
      findByUserIds.mockResolvedValue(
        new Map([
          [1, preferences([NotificationArea.TOURNAMENTS], QuietHoursMode.OFF)],
          [2, preferences([], QuietHoursMode.DEFAULT)],
          [3, preferences([], QuietHoursMode.OFF)],
        ]),
      )

      await notifier.notify([1, 2, 3], NotificationKey.MATCH_READY)

      expect(findByUserIds).toHaveBeenCalledWith([1, 2, 3])
      expect(create).toHaveBeenCalledWith(expect.anything(), [1, 2, 3], [1, 2])
      expect(send).toHaveBeenCalledWith(
        [3],
        expect.any(String),
        expect.any(String),
      )
    })

    it('pushes an exempt key during quiet hours', async () => {
      const send = vi.fn().mockResolvedValue(undefined)
      const { notifier, create, findByUserIds } = setup({ send }, NIGHT)
      findByUserIds.mockResolvedValue(
        new Map([
          [1, preferences([], QuietHoursMode.DEFAULT)],
          [2, preferences([], QuietHoursMode.OFF)],
        ]),
      )

      await notifier.notify([1, 2], NotificationKey.DUTY_SHIFT_REMINDER, {
        title: 'Entrance',
        time: '04:00',
        note: '',
      })

      expect(create).toHaveBeenCalledWith(expect.anything(), [1, 2], [])
      expect(send).toHaveBeenCalledWith(
        [1, 2],
        expect.any(String),
        '/general/duty',
      )
    })

    describe('do not disturb', () => {
      // 12:00 UTC is midday in Berlin, so only do not disturb can silence a user here
      const doNotDisturb = (until: Date | null) => ({
        mutedAreas: [],
        quietHoursMode: QuietHoursMode.OFF,
        quietHoursStart: null,
        quietHoursEnd: null,
        doNotDisturbUntil: until,
      })
      const inAnHour = new Date(NOW.getTime() + 3_600_000)

      it('holds back the push while do not disturb holds', async () => {
        const send = vi.fn().mockResolvedValue(undefined)
        const { notifier, findByUserIds } = setup({ send })
        findByUserIds.mockResolvedValue(
          new Map([
            [1, doNotDisturb(inAnHour)],
            [2, doNotDisturb(null)],
          ]),
        )

        await notifier.notify([1, 2], NotificationKey.ORDER_READY, { order: 1 })

        expect(send).toHaveBeenCalledWith(
          [2],
          expect.any(String),
          expect.any(String),
        )
      })

      it('stores the notification', async () => {
        const send = vi.fn().mockResolvedValue(undefined)
        const { notifier, create, findByUserIds } = setup({ send })
        findByUserIds.mockResolvedValue(new Map([[1, doNotDisturb(inAnHour)]]))

        await notifier.notify([1], NotificationKey.ORDER_READY, { order: 1 })

        expect(create).toHaveBeenCalledWith(expect.anything(), [1], [1])
        expect(send).not.toHaveBeenCalled()
      })

      it('pushes again after its end', async () => {
        const send = vi.fn().mockResolvedValue(undefined)
        const { notifier, findByUserIds } = setup({ send }, inAnHour)
        findByUserIds.mockResolvedValue(new Map([[1, doNotDisturb(inAnHour)]]))

        await notifier.notify([1], NotificationKey.ORDER_READY, { order: 1 })

        expect(send).toHaveBeenCalledWith(
          [1],
          expect.any(String),
          expect.any(String),
        )
      })

      it('lets an exempt key through', async () => {
        const send = vi.fn().mockResolvedValue(undefined)
        const { notifier, create, findByUserIds } = setup({ send })
        findByUserIds.mockResolvedValue(new Map([[1, doNotDisturb(inAnHour)]]))

        await notifier.notify([1], NotificationKey.DUTY_SHIFT_REMINDER, {
          title: 'Entrance',
          time: '04:00',
          note: '',
        })

        expect(create).toHaveBeenCalledWith(expect.anything(), [1], [])
        expect(send).toHaveBeenCalledWith(
          [1],
          expect.any(String),
          '/general/duty',
        )
      })
    })

    it('keeps an exempt key silent when the area is muted', async () => {
      const send = vi.fn().mockResolvedValue(undefined)
      const { notifier, create, findByUserIds } = setup({ send }, NIGHT)
      findByUserIds.mockResolvedValue(
        new Map([
          [1, preferences([NotificationArea.DUTY], QuietHoursMode.OFF)],
          [2, preferences([], QuietHoursMode.DEFAULT)],
        ]),
      )

      await notifier.notify([1, 2], NotificationKey.DUTY_SHIFT_UNHELD, {
        title: 'Entrance',
        time: '04:00',
      })

      expect(create).toHaveBeenCalledWith(expect.anything(), [1, 2], [1])
      expect(send).toHaveBeenCalledWith(
        [2],
        expect.any(String),
        '/general/duty',
      )
    })

    it('stores but does not push when everybody is silent', async () => {
      const send = vi.fn().mockResolvedValue(undefined)
      const { notifier, create, publish } = setup({ send }, NIGHT)

      await notifier.notify([1, 2], NotificationKey.ORDER_READY)

      expect(create).toHaveBeenCalledWith(expect.anything(), [1, 2], [1, 2])
      expect(publish).toHaveBeenCalledWith([LiveUpdateTopic.ANNOUNCEMENTS])
      expect(send).not.toHaveBeenCalled()
    })

    it('pushes everybody by day when nobody muted', async () => {
      const send = vi.fn().mockResolvedValue(undefined)
      const { notifier, create } = setup({ send })

      await notifier.notify([1, 2], NotificationKey.MATCH_READY)

      expect(create).toHaveBeenCalledWith(expect.anything(), [1, 2], [])
      expect(send).toHaveBeenCalledWith(
        [1, 2],
        expect.any(String),
        expect.any(String),
      )
    })

    it('treats a recipient without preferences as default without mutes', async () => {
      const { notifier, create } = setup(null, NIGHT)

      await notifier.notify([9], NotificationKey.ORDER_READY)

      expect(create).toHaveBeenCalledWith(expect.anything(), [9], [9])
    })

    it('resolves false when the preferences cannot be read', async () => {
      const { notifier, create, findByUserIds, log } = setup()
      findByUserIds.mockRejectedValue(new Error('db down'))

      await expect(
        notifier.notify([3], NotificationKey.ORDER_READY),
      ).resolves.toBe(false)

      expect(create).not.toHaveBeenCalled()
      expect(log.error).toHaveBeenCalledTimes(1)
    })
  })

  describe('pushChat', () => {
    const NIGHT = new Date('2026-11-20T02:00:00.000Z')
    const params = {
      author: 'Anna',
      conversation: 'Lobby',
      text: 'Hello',
      conversationId: 7,
    }

    it('pushes a chat message without storing an announcement', async () => {
      const send = vi.fn().mockResolvedValue(undefined)
      const { notifier, create, publish } = setup({ send })

      await notifier.pushChat([1, 2], NotificationKey.CHAT_MESSAGE, params)

      expect(send).toHaveBeenCalledWith(
        [1, 2],
        'Anna in Lobby: Hello',
        '/general/chat?c=7',
      )
      expect(create).not.toHaveBeenCalled()
      expect(publish).not.toHaveBeenCalled()
    })

    it('writes a mention in the language of the party', async () => {
      const send = vi.fn().mockResolvedValue(undefined)
      const { notifier } = setup({ send })

      await notifier.pushChat([1], NotificationKey.CHAT_MENTION, params)

      expect(send).toHaveBeenCalledWith(
        [1],
        'Anna mentioned you in Lobby: Hello',
        '/general/chat?c=7',
      )
    })

    it('leaves out users who muted chat and users in their quiet hours', async () => {
      const send = vi.fn().mockResolvedValue(undefined)
      const { notifier, findByUserIds } = setup({ send }, NIGHT)
      const preferences = (
        mutedAreas: NotificationArea[],
        quietHoursMode: QuietHoursMode,
      ) => ({
        mutedAreas,
        quietHoursMode,
        quietHoursStart: null,
        quietHoursEnd: null,
        doNotDisturbUntil: null,
      })
      findByUserIds.mockResolvedValue(
        new Map([
          [1, preferences([NotificationArea.CHAT], QuietHoursMode.OFF)],
          [2, preferences([], QuietHoursMode.DEFAULT)],
          [3, preferences([], QuietHoursMode.OFF)],
        ]),
      )

      await notifier.pushChat([1, 2, 3], NotificationKey.CHAT_MESSAGE, params)

      expect(findByUserIds).toHaveBeenCalledWith([1, 2, 3])
      expect(send).toHaveBeenCalledWith(
        [3],
        expect.any(String),
        expect.any(String),
      )
    })

    it('sends nothing when everybody is silent or nobody is left', async () => {
      const send = vi.fn().mockResolvedValue(undefined)
      const { notifier } = setup({ send }, NIGHT)

      await notifier.pushChat([1], NotificationKey.CHAT_MESSAGE, params)
      await notifier.pushChat([], NotificationKey.CHAT_MESSAGE, params)

      expect(send).not.toHaveBeenCalled()
    })

    it('cuts the text to 100 characters', async () => {
      const send = vi.fn().mockResolvedValue(undefined)
      const { notifier } = setup({ send })

      await notifier.pushChat([1], NotificationKey.CHAT_MESSAGE, {
        ...params,
        text: 'a'.repeat(101),
      })
      await notifier.pushChat([1], NotificationKey.CHAT_MESSAGE, {
        ...params,
        text: 'b'.repeat(100),
      })
      await notifier.pushChat([1], NotificationKey.CHAT_MESSAGE, {
        ...params,
        text: '😀'.repeat(150),
      })

      expect(send).toHaveBeenNthCalledWith(
        1,
        [1],
        `Anna in Lobby: ${'a'.repeat(99)}…`,
        expect.any(String),
      )
      expect(send).toHaveBeenNthCalledWith(
        2,
        [1],
        `Anna in Lobby: ${'b'.repeat(100)}`,
        expect.any(String),
      )
      expect(send).toHaveBeenNthCalledWith(
        3,
        [1],
        `Anna in Lobby: ${'😀'.repeat(99)}…`,
        expect.any(String),
      )
    })

    it('logs a failed push and resolves', async () => {
      const send = vi.fn().mockRejectedValue(new Error('push down'))
      const { notifier, log } = setup({ send })

      await expect(
        notifier.pushChat([1], NotificationKey.CHAT_MESSAGE, params),
      ).resolves.toBeUndefined()

      expect(log.warn).toHaveBeenCalledTimes(1)
    })

    it('logs a failed lookup of the silent users and resolves', async () => {
      const send = vi.fn().mockResolvedValue(undefined)
      const { notifier, findByUserIds, log } = setup({ send })
      findByUserIds.mockRejectedValue(new Error('db down'))

      await expect(
        notifier.pushChat([1], NotificationKey.CHAT_MESSAGE, params),
      ).resolves.toBeUndefined()

      expect(send).not.toHaveBeenCalled()
      expect(log.error).toHaveBeenCalledTimes(1)
    })
  })
})

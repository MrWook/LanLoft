import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest'
import { AnnouncementTargetKind } from '@repo/shared/src/api/general/announcements/announcementTargets.schema'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { WebhookEventKind } from '@repo/shared/src/api/admin/settings/webhooks.schema'
import WebhooksTestRepository from '~/tests/db/repositories/WebhooksTest'
import WebhookDeliveriesTestRepository from '~/tests/db/repositories/WebhookDeliveriesTest'
import createIsolatedDatabase, {
  ISOLATED_DATABASE_TIMEOUT,
  type IsolatedDatabase,
} from '~/tests/setup/createIsolatedDatabase'
import sendAnnouncement, { skipLateAnnouncement } from './sendAnnouncement'

const announceWithId = vi.fn()
const resolveRecipients = vi.fn()
const settleUnchanged = vi.fn()
const skipUnchanged = vi.fn()
const publish = vi.fn()
const findAll = vi.fn()
const log = { warn: vi.fn() }
const postToChat = vi.fn()
const enqueueWebhooks = vi.fn()
const wakeWebhooks = vi.fn()

// a claim that moves the entry to the given time, null for none
const movingTo = (nextSendAt: Date | null): unknown => {
  const repeat: unknown = expect.objectContaining({ nextSendAt })
  return expect.objectContaining({ repeat })
}

const deps = () => ({
  notifier: { announceWithId },
  scheduled: { resolveRecipients, settleUnchanged, skipUnchanged },
  settings: { findAll },
  publish,
  log,
  postToChat,
  enqueueWebhooks,
  wakeWebhooks,
})

describe('sendAnnouncement', () => {
  beforeEach(() => {
    announceWithId.mockReset().mockResolvedValue({ outcome: 'sent', id: 1 })
    resolveRecipients.mockReset().mockResolvedValue([])
    settleUnchanged.mockReset().mockResolvedValue(true)
    skipUnchanged.mockReset().mockResolvedValue(true)
    findAll.mockReset().mockResolvedValue([
      { name: 'lanPartyStart', value: '2019-11-22' },
      { name: 'lanPartyEnd', value: '2019-11-24' },
      { name: 'timeZone', value: 'UTC' },
    ])
    publish.mockReset()
    log.warn.mockReset()
    postToChat.mockReset().mockResolvedValue(undefined)
    enqueueWebhooks.mockReset().mockResolvedValue(1)
    wakeWebhooks.mockReset()
  })

  it('should send an announcement without targets to everyone', async () => {
    await expect(
      sendAnnouncement(deps(), {
        message: 'Doors close',
        targets: [],
        authorId: 5,
      }),
    ).resolves.toEqual({ outcome: 'sent', id: 1 })

    expect(announceWithId).toHaveBeenCalledExactlyOnceWith(
      'Doors close',
      null,
      undefined,
      undefined,
    )
    expect(resolveRecipients).not.toHaveBeenCalled()
  })

  it('should post an announcement to everyone into the room', async () => {
    await sendAnnouncement(deps(), {
      message: 'Doors close',
      targets: [],
      authorId: 5,
    })

    expect(postToChat).toHaveBeenCalledExactlyOnceWith({
      authorId: 5,
      message: 'Doors close',
    })
  })

  it('should not post a targeted announcement', async () => {
    resolveRecipients.mockResolvedValue([4, 5])

    await sendAnnouncement(deps(), {
      message: 'Finals',
      targets: [{ kind: AnnouncementTargetKind.TOURNAMENT, id: 2 }],
      authorId: 5,
    })

    expect(postToChat).not.toHaveBeenCalled()
  })

  it.each([
    { outcome: 'failed', id: null },
    { outcome: 'sent', id: null },
  ])(
    'should not post when the outcome is $outcome without an id',
    async (result) => {
      announceWithId.mockResolvedValue(result)

      await sendAnnouncement(deps(), {
        message: 'Doors close',
        targets: [],
        authorId: 5,
      })

      expect(postToChat).not.toHaveBeenCalled()
    },
  )

  it('should send a targeted announcement to the resolved recipients', async () => {
    const targets = [{ kind: AnnouncementTargetKind.TOURNAMENT, id: 2 }]
    resolveRecipients.mockResolvedValue([4, 5])
    announceWithId.mockResolvedValue({ outcome: 'failed', id: null })

    await expect(
      sendAnnouncement(deps(), {
        authorId: 5,
        message: 'Finals',
        targets,
        scheduledId: 7,
      }),
    ).resolves.toEqual({ outcome: 'failed', id: null })

    expect(resolveRecipients).toHaveBeenCalledExactlyOnceWith(targets)
    expect(announceWithId).toHaveBeenCalledExactlyOnceWith('Finals', [4, 5], {
      id: 7,
      message: 'Finals',
      targets,
      takeoverSeconds: null,
      dueBy: undefined,
    })
    expect(settleUnchanged).not.toHaveBeenCalled()
  })

  it('should drop a scheduled entry whose targets resolve to nobody, and log it', async () => {
    await expect(
      sendAnnouncement(deps(), {
        authorId: 5,
        message: 'Finals',
        targets: [{ kind: AnnouncementTargetKind.PERMISSION_GROUP, id: 3 }],
        scheduledId: 7,
      }),
    ).resolves.toEqual({ outcome: 'nobody', id: null })

    expect(settleUnchanged).toHaveBeenCalledExactlyOnceWith({
      id: 7,
      message: 'Finals',
      targets: [{ kind: AnnouncementTargetKind.PERMISSION_GROUP, id: 3 }],
      takeoverSeconds: null,
      dueBy: undefined,
    })
    // the pending list of the admin page lost an entry
    expect(publish).toHaveBeenCalledExactlyOnceWith([
      LiveUpdateTopic.ANNOUNCEMENTS,
    ])
    expect(announceWithId).not.toHaveBeenCalled()
    expect(log.warn).toHaveBeenCalledOnce()
  })

  it('should keep an entry that was edited meanwhile when its old targets resolve to nobody', async () => {
    settleUnchanged.mockResolvedValue(false)

    await expect(
      sendAnnouncement(deps(), {
        authorId: 5,
        message: 'Finals',
        targets: [{ kind: AnnouncementTargetKind.PERMISSION_GROUP, id: 3 }],
        scheduledId: 7,
      }),
    ).resolves.toEqual({ outcome: 'sent', id: null })

    expect(publish).not.toHaveBeenCalled()
    expect(announceWithId).not.toHaveBeenCalled()
  })

  it('should log and send nothing when an immediate announcement resolves to nobody', async () => {
    await expect(
      sendAnnouncement(deps(), {
        authorId: 5,
        message: 'Finals',
        targets: [{ kind: AnnouncementTargetKind.SEATING_PLAN, id: 3 }],
      }),
    ).resolves.toEqual({ outcome: 'nobody', id: null })

    expect(settleUnchanged).not.toHaveBeenCalled()
    expect(publish).not.toHaveBeenCalled()
    expect(announceWithId).not.toHaveBeenCalled()
    expect(log.warn).toHaveBeenCalledOnce()
  })
  describe('a repeating entry', () => {
    const repeat = (until: Date | null) => ({
      sendAt: new Date('2019-11-22T20:00:00.000Z'),
      anchorAt: new Date('2019-11-22T20:00:00.000Z'),
      everyHours: 6,
      until,
    })

    it('should move by N hours after the run', async () => {
      const dueBy = new Date('2019-11-22T20:00:30.000Z')
      await sendAnnouncement(deps(), {
        authorId: 5,
        message: 'Doors close',
        targets: [],
        scheduledId: 7,
        dueBy,
        repeat: repeat(null),
      })

      expect(announceWithId).toHaveBeenCalledExactlyOnceWith(
        'Doors close',
        null,
        expect.objectContaining({
          repeat: {
            ...repeat(null),
            nextSendAt: new Date('2019-11-23T02:00:00.000Z'),
          },
        }),
        undefined,
      )
    })

    it('should delete after repeatUntil', async () => {
      await sendAnnouncement(deps(), {
        authorId: 5,
        message: 'Doors close',
        targets: [],
        scheduledId: 7,
        dueBy: new Date('2019-11-22T20:00:30.000Z'),
        repeat: repeat(new Date('2019-11-23T01:00:00.000Z')),
      })

      expect(announceWithId).toHaveBeenCalledExactlyOnceWith(
        'Doors close',
        null,
        movingTo(null),
        undefined,
      )
    })

    it("should delete after the party's end", async () => {
      await sendAnnouncement(deps(), {
        authorId: 5,
        message: 'Doors close',
        targets: [],
        scheduledId: 7,
        dueBy: new Date('2019-11-24T20:00:30.000Z'),
        repeat: {
          ...repeat(null),
          sendAt: new Date('2019-11-24T20:00:00.000Z'),
        },
      })

      expect(announceWithId).toHaveBeenCalledExactlyOnceWith(
        'Doors close',
        null,
        movingTo(null),
        undefined,
      )
    })

    it('should move a long overdue row to the first time after the run', async () => {
      await sendAnnouncement(deps(), {
        authorId: 5,
        message: 'Doors close',
        targets: [],
        scheduledId: 7,
        dueBy: new Date('2019-11-23T21:30:00.000Z'),
        repeat: repeat(null),
      })

      expect(announceWithId).toHaveBeenCalledExactlyOnceWith(
        'Doors close',
        null,
        movingTo(new Date('2019-11-24T02:00:00.000Z')),
        undefined,
      )
    })

    it('should move a repeating entry without recipients too', async () => {
      await sendAnnouncement(deps(), {
        authorId: 5,
        message: 'Finals',
        targets: [{ kind: AnnouncementTargetKind.TOURNAMENT, id: 2 }],
        scheduledId: 7,
        dueBy: new Date('2019-11-22T20:00:30.000Z'),
        repeat: repeat(null),
      })

      expect(settleUnchanged).toHaveBeenCalledExactlyOnceWith(
        movingTo(new Date('2019-11-23T02:00:00.000Z')),
      )
    })
  })

  describe('skipLateAnnouncement', () => {
    const late = {
      message: 'The tournament starts in 10 minutes',
      targets: [],
      scheduledId: 7,
      sendAt: new Date('2019-11-22T20:00:00.000Z'),
      dueBy: new Date('2019-11-22T23:00:00.000Z'),
    }

    it('should keep a one-off entry as missed at the run without sending it, and tell the admin page', async () => {
      await expect(skipLateAnnouncement(deps(), late)).resolves.toBe(true)

      expect(skipUnchanged).toHaveBeenCalledExactlyOnceWith(
        {
          id: 7,
          message: late.message,
          targets: [],
          takeoverSeconds: null,
          dueBy: late.dueBy,
        },
        late.dueBy,
      )
      expect(announceWithId).not.toHaveBeenCalled()
      expect(postToChat).not.toHaveBeenCalled()
      expect(enqueueWebhooks).not.toHaveBeenCalled()
      expect(publish).toHaveBeenCalledExactlyOnceWith([
        LiveUpdateTopic.ANNOUNCEMENTS,
      ])
      expect(log.warn).toHaveBeenCalledOnce()
    })

    it('should move a repeating entry to its first time after the run', async () => {
      await skipLateAnnouncement(deps(), {
        ...late,
        repeat: {
          sendAt: late.sendAt,
          anchorAt: late.sendAt,
          everyHours: 6,
          until: null,
        },
      })

      expect(skipUnchanged).toHaveBeenCalledExactlyOnceWith(
        movingTo(new Date('2019-11-23T02:00:00.000Z')),
        late.dueBy,
      )
      expect(announceWithId).not.toHaveBeenCalled()
    })

    it('should leave an entry edited meanwhile alone', async () => {
      skipUnchanged.mockResolvedValue(false)

      await expect(skipLateAnnouncement(deps(), late)).resolves.toBe(false)

      expect(publish).not.toHaveBeenCalled()
      expect(log.warn).not.toHaveBeenCalled()
    })
  })

  describe('the webhooks', () => {
    it('should enqueue a public announcement and wake the sender', async () => {
      vi.useFakeTimers({ toFake: ['Date'] })
      vi.setSystemTime(new Date('2026-12-27T20:00:00.000Z'))
      try {
        await sendAnnouncement(deps(), {
          message: 'Pizza is here',
          targets: [],
          authorId: 5,
        })
      } finally {
        vi.useRealTimers()
      }

      expect(enqueueWebhooks).toHaveBeenCalledExactlyOnceWith(
        {
          kind: WebhookEventKind.ANNOUNCEMENT,
          text: 'Pizza is here',
          sentAt: new Date('2026-12-27T20:00:00.000Z'),
        },
        5,
      )
      expect(wakeWebhooks).toHaveBeenCalledOnce()
      expect(enqueueWebhooks.mock.invocationCallOrder[0]).toBeLessThan(
        wakeWebhooks.mock.invocationCallOrder[0],
      )
    })

    it('should not wake the sender when no webhook receives the event', async () => {
      enqueueWebhooks.mockResolvedValue(0)

      await sendAnnouncement(deps(), {
        message: 'Pizza is here',
        targets: [],
        authorId: 5,
      })

      expect(wakeWebhooks).not.toHaveBeenCalled()
    })

    it('leaves out a targeted announcement', async () => {
      resolveRecipients.mockResolvedValue([4, 5])

      await sendAnnouncement(deps(), {
        message: 'Finals',
        targets: [{ kind: AnnouncementTargetKind.TOURNAMENT, id: 2 }],
        authorId: 5,
      })

      expect(announceWithId).toHaveBeenCalledOnce()
      expect(enqueueWebhooks).not.toHaveBeenCalled()
      expect(wakeWebhooks).not.toHaveBeenCalled()
    })

    it.each([
      { outcome: 'failed', id: null },
      { outcome: 'sent', id: null },
    ])(
      'should enqueue nothing when the outcome is $outcome without an id',
      async (result) => {
        announceWithId.mockResolvedValue(result)

        await sendAnnouncement(deps(), {
          message: 'Doors close',
          targets: [],
          authorId: 5,
        })

        expect(enqueueWebhooks).not.toHaveBeenCalled()
      },
    )

    it('enqueues a scheduled announcement', async () => {
      await sendAnnouncement(deps(), {
        message: 'Doors close',
        targets: [],
        authorId: 5,
        scheduledId: 7,
        dueBy: new Date('2019-11-22T20:00:30.000Z'),
      })

      expect(enqueueWebhooks).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({
          kind: WebhookEventKind.ANNOUNCEMENT,
          text: 'Doors close',
        }) as unknown,
        5,
      )
      expect(wakeWebhooks).toHaveBeenCalledOnce()
    })

    it('sends the announcement when enqueueing fails', async () => {
      const failure = new Error('Deadlock found')
      enqueueWebhooks.mockRejectedValue(failure)

      await expect(
        sendAnnouncement(deps(), {
          message: 'Doors close',
          targets: [],
          authorId: 5,
        }),
      ).resolves.toEqual({ outcome: 'sent', id: 1 })

      expect(log.warn).toHaveBeenCalledExactlyOnceWith(
        { err: failure },
        expect.any(String),
      )
      expect(wakeWebhooks).not.toHaveBeenCalled()
      // the room gets it all the same
      expect(postToChat).toHaveBeenCalledOnce()
    })

    // On a database of its own, as it counts and empties the webhooks and their deliveries
    describe('on the database', () => {
      let drizzleSetup: IsolatedDatabase
      let webhooks: WebhooksTestRepository
      let deliveries: WebhookDeliveriesTestRepository

      const send = async () =>
        await sendAnnouncement(
          {
            ...deps(),
            enqueueWebhooks: async (event, authorId) =>
              await deliveries.enqueue(drizzleSetup.db, event, authorId),
          },
          { message: 'Pizza is here', targets: [], authorId: 5 },
        )

      const deliveredTo = async () =>
        (await deliveries.findAll()).map(({ webhookId }) => webhookId)

      beforeAll(async () => {
        drizzleSetup = await createIsolatedDatabase()
        webhooks = new WebhooksTestRepository(drizzleSetup.db)
        deliveries = new WebhookDeliveriesTestRepository(drizzleSetup.db)
      }, ISOLATED_DATABASE_TIMEOUT)

      beforeEach(async () => {
        await deliveries.deleteAll()
        await webhooks.deleteAll()
      })

      afterAll(async () => {
        await drizzleSetup.stop()
      })

      it('enqueues a public announcement once per matching webhook', async () => {
        const discord = await webhooks.seedEntry({ events: 'announcement' })
        const json = await webhooks.seedEntry({
          events: 'announcement,tournamentFinished',
        })

        await send()

        expect(await deliveredTo()).toEqual([discord.id, json.id])
        expect(wakeWebhooks).toHaveBeenCalledOnce()
      })

      it('leaves out a webhook without the event', async () => {
        const receiver = await webhooks.seedEntry({ events: 'announcement' })
        await webhooks.seedEntry({ events: 'tournamentFinished' })

        await send()

        expect(await deliveredTo()).toEqual([receiver.id])
      })

      it('leaves out an inactive webhook', async () => {
        const receiver = await webhooks.seedEntry({ events: 'announcement' })
        await webhooks.seedEntry({ events: 'announcement', isActive: false })

        await send()

        expect(await deliveredTo()).toEqual([receiver.id])
      })
    })
  })
})

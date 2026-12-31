import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AnnouncementTargetKind } from '@repo/shared/src/api/general/announcements/announcementTargets.schema'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import sendAnnouncement from './sendAnnouncement'

const announceWithId = vi.fn()
const resolveRecipients = vi.fn()
const settleUnchanged = vi.fn()
const publish = vi.fn()
const findAll = vi.fn()
const log = { warn: vi.fn() }
const postToChat = vi.fn()

// a claim that moves the entry to the given time, null for none
const movingTo = (nextSendAt: Date | null): unknown => {
  const repeat: unknown = expect.objectContaining({ nextSendAt })
  return expect.objectContaining({ repeat })
}

const deps = () => ({
  notifier: { announceWithId },
  scheduled: { resolveRecipients, settleUnchanged },
  settings: { findAll },
  publish,
  log,
  postToChat,
})

describe('sendAnnouncement', () => {
  beforeEach(() => {
    announceWithId.mockReset().mockResolvedValue({ outcome: 'sent', id: 1 })
    resolveRecipients.mockReset().mockResolvedValue([])
    settleUnchanged.mockReset().mockResolvedValue(true)
    findAll.mockReset().mockResolvedValue([
      { name: 'lanPartyStart', value: '2019-11-22' },
      { name: 'lanPartyEnd', value: '2019-11-24' },
      { name: 'timeZone', value: 'UTC' },
    ])
    publish.mockReset()
    log.warn.mockReset()
    postToChat.mockReset().mockResolvedValue(undefined)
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
})

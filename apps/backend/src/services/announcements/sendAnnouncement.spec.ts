import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AnnouncementTargetKind } from '@repo/shared/src/api/general/announcements/announcementTargets.schema'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import sendAnnouncement from './sendAnnouncement'

const announceWithId = vi.fn()
const resolveRecipients = vi.fn()
const removeUnchanged = vi.fn()
const publish = vi.fn()
const log = { warn: vi.fn() }

const deps = () => ({
  notifier: { announceWithId },
  scheduled: { resolveRecipients, removeUnchanged },
  publish,
  log,
})

describe('sendAnnouncement', () => {
  beforeEach(() => {
    announceWithId.mockReset().mockResolvedValue({ outcome: 'sent', id: 1 })
    resolveRecipients.mockReset().mockResolvedValue([])
    removeUnchanged.mockReset().mockResolvedValue(true)
    publish.mockReset()
    log.warn.mockReset()
  })

  it('should send an announcement without targets to everyone', async () => {
    await expect(
      sendAnnouncement(deps(), { message: 'Doors close', targets: [] }),
    ).resolves.toEqual({ outcome: 'sent', id: 1 })

    expect(announceWithId).toHaveBeenCalledExactlyOnceWith(
      'Doors close',
      null,
      undefined,
      undefined,
    )
    expect(resolveRecipients).not.toHaveBeenCalled()
  })

  it('should send a targeted announcement to the resolved recipients', async () => {
    const targets = [{ kind: AnnouncementTargetKind.TOURNAMENT, id: 2 }]
    resolveRecipients.mockResolvedValue([4, 5])
    announceWithId.mockResolvedValue({ outcome: 'failed', id: null })

    await expect(
      sendAnnouncement(deps(), {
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
    expect(removeUnchanged).not.toHaveBeenCalled()
  })

  it('should drop a scheduled entry whose targets resolve to nobody, and log it', async () => {
    await expect(
      sendAnnouncement(deps(), {
        message: 'Finals',
        targets: [{ kind: AnnouncementTargetKind.PERMISSION_GROUP, id: 3 }],
        scheduledId: 7,
      }),
    ).resolves.toEqual({ outcome: 'nobody', id: null })

    expect(removeUnchanged).toHaveBeenCalledExactlyOnceWith({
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
    removeUnchanged.mockResolvedValue(false)

    await expect(
      sendAnnouncement(deps(), {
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
        message: 'Finals',
        targets: [{ kind: AnnouncementTargetKind.SEATING_PLAN, id: 3 }],
      }),
    ).resolves.toEqual({ outcome: 'nobody', id: null })

    expect(removeUnchanged).not.toHaveBeenCalled()
    expect(publish).not.toHaveBeenCalled()
    expect(announceWithId).not.toHaveBeenCalled()
    expect(log.warn).toHaveBeenCalledOnce()
  })
})

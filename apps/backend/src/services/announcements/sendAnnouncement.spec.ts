import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AnnouncementTargetKind } from '@repo/shared/src/api/general/announcements/announcementTargets.schema'
import sendAnnouncement from './sendAnnouncement'

const announceWithId = vi.fn()
const resolveRecipients = vi.fn()
const remove = vi.fn()
const log = { warn: vi.fn() }

const deps = () => ({
  notifier: { announceWithId },
  scheduled: { resolveRecipients, remove },
  log,
})

describe('sendAnnouncement', () => {
  beforeEach(() => {
    announceWithId.mockReset().mockResolvedValue({ outcome: 'sent', id: 1 })
    resolveRecipients.mockReset().mockResolvedValue([])
    remove.mockReset().mockResolvedValue(true)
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
    expect(announceWithId).toHaveBeenCalledExactlyOnceWith('Finals', [4, 5], 7)
    expect(remove).not.toHaveBeenCalled()
  })

  it('should drop a scheduled entry whose targets resolve to nobody, and log it', async () => {
    await expect(
      sendAnnouncement(deps(), {
        message: 'Finals',
        targets: [{ kind: AnnouncementTargetKind.PERMISSION_GROUP, id: 3 }],
        scheduledId: 7,
      }),
    ).resolves.toEqual({ outcome: 'nobody', id: null })

    expect(remove).toHaveBeenCalledExactlyOnceWith(7)
    expect(announceWithId).not.toHaveBeenCalled()
    expect(log.warn).toHaveBeenCalledOnce()
  })

  it('should log and send nothing when an immediate announcement resolves to nobody', async () => {
    await expect(
      sendAnnouncement(deps(), {
        message: 'Finals',
        targets: [{ kind: AnnouncementTargetKind.SEATING_PLAN, id: 3 }],
      }),
    ).resolves.toEqual({ outcome: 'nobody', id: null })

    expect(remove).not.toHaveBeenCalled()
    expect(announceWithId).not.toHaveBeenCalled()
    expect(log.warn).toHaveBeenCalledOnce()
  })
})

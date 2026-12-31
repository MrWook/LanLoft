import { describe, expect, it, vi } from 'vitest'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { AnnouncementTargetKind } from '@repo/shared/src/api/general/announcements/announcementTargets.schema'
import SettingsRepository from '../../../../db/repository/Settings'
import ScheduledAnnouncementsRepository from '../../../../db/repository/ScheduledAnnouncements'
import Notifier, {
  type AnnouncementResult,
} from '../../../../services/notifications/Notifier'
import {
  injectAs,
  routeConfigsOf,
} from '../../../../../tests/tournament/routeHarness'
import type { ErrorBody } from '~/tests/utils/errorBody'
import sendScheduledRoute from './send.route'

const send = async (id: string, sendAt = '2026-12-01T19:30:00.000Z') =>
  await injectAs(
    sendScheduledRoute,
    { method: 'POST', url: `/scheduled/${id}/send`, payload: { sendAt } },
    undefined,
    '/scheduled',
  )

describe('POST /admin/announcements/scheduled/:id/send', () => {
  const mockEntry = (
    targets: { kind: AnnouncementTargetKind; id: number }[] = [],
    takeoverSeconds: number | null = null,
  ) =>
    vi
      .spyOn(ScheduledAnnouncementsRepository.prototype, 'findById')
      .mockResolvedValue({
        id: 4,
        createdBy: 8,
        message: 'Doors open',
        takeoverSeconds: takeoverSeconds,
        targets,
      })
  const mockSend = (
    id: number | null = 7,
    outcome: AnnouncementResult['outcome'] = 'sent',
  ) =>
    vi
      .spyOn(Notifier.prototype, 'announceWithId')
      .mockResolvedValue({ outcome, id })

  it('should need the edit permission and publish the announcements topic', async () => {
    expect(await routeConfigsOf(sendScheduledRoute)).toEqual([
      {
        method: 'POST',
        config: {
          name: 'announcementsScheduledEdit',
          isPermissionNeeded: true,
          liveUpdateTopics: [LiveUpdateTopic.ANNOUNCEMENTS],
        },
      },
    ])
  })

  it('should send one for everyone with its entry, which the stored announcement takes along', async () => {
    mockEntry()
    const announce = mockSend(7)

    const response = await send('4')

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ id: 7 })
    expect(announce).toHaveBeenCalledExactlyOnceWith(
      'Doors open',
      null,
      {
        id: 4,
        message: 'Doors open',
        targets: [],
        takeoverSeconds: null,
        dueBy: undefined,
      },
      null,
    )
  })

  it('should send the takeover seconds of the entry along', async () => {
    mockEntry([], 120)
    const announce = mockSend(7)

    await send('4')

    expect(announce).toHaveBeenCalledExactlyOnceWith(
      'Doors open',
      null,
      expect.objectContaining({ id: 4 }),
      120,
    )
  })

  it('should send a targeted one to the recipients its targets have now', async () => {
    mockEntry([{ kind: AnnouncementTargetKind.TOURNAMENT, id: 2 }])
    const resolve = vi
      .spyOn(ScheduledAnnouncementsRepository.prototype, 'resolveRecipients')
      .mockResolvedValue([3, 5])
    const announce = mockSend(7)

    await send('4')

    expect(resolve).toHaveBeenCalledExactlyOnceWith([
      { kind: AnnouncementTargetKind.TOURNAMENT, id: 2 },
    ])
    expect(announce).toHaveBeenCalledExactlyOnceWith('Doors open', [3, 5], {
      id: 4,
      message: 'Doors open',
      targets: [{ kind: AnnouncementTargetKind.TOURNAMENT, id: 2 }],
      takeoverSeconds: null,
      dueBy: undefined,
    })
  })

  it('should answer without an id when the targets reach nobody', async () => {
    mockEntry([{ kind: AnnouncementTargetKind.TOURNAMENT, id: 2 }])
    vi.spyOn(
      ScheduledAnnouncementsRepository.prototype,
      'resolveRecipients',
    ).mockResolvedValue([])
    const remove = vi
      .spyOn(ScheduledAnnouncementsRepository.prototype, 'settleUnchanged')
      .mockResolvedValue(true)
    const announce = mockSend()

    const response = await send('4')

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ id: null })
    expect(remove).toHaveBeenCalledExactlyOnceWith({
      id: 4,
      message: 'Doors open',
      targets: [{ kind: AnnouncementTargetKind.TOURNAMENT, id: 2 }],
      takeoverSeconds: null,
      dueBy: undefined,
    })
    expect(announce).not.toHaveBeenCalled()
  })

  it('should answer 404 for one that was sent or deleted meanwhile', async () => {
    vi.spyOn(
      ScheduledAnnouncementsRepository.prototype,
      'findById',
    ).mockResolvedValue(null)
    const announce = mockSend()

    const response = await send('4')

    expect(response.statusCode).toBe(404)
    expect(announce).not.toHaveBeenCalled()
  })

  it('should answer 500 when the announcement could not be stored', async () => {
    mockEntry()
    mockSend(null, 'failed')

    const response = await send('4')

    expect(response.statusCode).toBe(500)
  })

  it('should send what is stored when the entry was edited after the read', async () => {
    const find = vi
      .spyOn(ScheduledAnnouncementsRepository.prototype, 'findById')
      .mockResolvedValueOnce({
        id: 4,
        createdBy: 8,
        message: 'Doors open',
        takeoverSeconds: null,
        targets: [],
      })
      .mockResolvedValueOnce({
        id: 4,
        createdBy: 8,
        message: 'Doors at nine',
        takeoverSeconds: 90,
        targets: [],
      })
    const announce = vi
      .spyOn(Notifier.prototype, 'announceWithId')
      .mockResolvedValueOnce({ outcome: 'sent', id: null })
      .mockResolvedValueOnce({ outcome: 'sent', id: 8 })

    const response = await send('4')

    expect(response.json()).toEqual({ id: 8 })
    expect(find).toHaveBeenCalledTimes(2)
    expect(announce).toHaveBeenNthCalledWith(
      2,
      'Doors at nine',
      null,
      {
        id: 4,
        message: 'Doors at nine',
        targets: [],
        takeoverSeconds: 90,
        dueBy: undefined,
      },
      90,
    )
  })

  it('should not send again when the entry is gone after a send without an id', async () => {
    const find = vi
      .spyOn(ScheduledAnnouncementsRepository.prototype, 'findById')
      .mockResolvedValueOnce({
        id: 4,
        createdBy: 8,
        message: 'Doors open',
        takeoverSeconds: null,
        targets: [],
      })
      .mockResolvedValueOnce(null)
    const announce = mockSend(null)

    const response = await send('4')

    expect(response.json()).toEqual({ id: null })
    expect(find).toHaveBeenCalledTimes(2)
    expect(announce).toHaveBeenCalledOnce()
  })

  it('should not send a repeating entry again that the scheduler moved to its next time', async () => {
    const repeat = (sendAt: string) => ({
      everyHours: 24,
      until: null,
      sendAt: new Date(sendAt),
      anchorAt: new Date('2026-12-01T19:30:00.000Z'),
    })
    vi.spyOn(SettingsRepository.prototype, 'findAll').mockResolvedValue([])
    const find = vi
      .spyOn(ScheduledAnnouncementsRepository.prototype, 'findById')
      .mockResolvedValueOnce({
        id: 4,
        createdBy: 8,
        message: 'Doors open',
        takeoverSeconds: null,
        targets: [],
        repeat: repeat('2026-12-01T19:30:00.000Z'),
      })
      .mockResolvedValueOnce({
        id: 4,
        createdBy: 8,
        message: 'Doors open',
        takeoverSeconds: null,
        targets: [],
        repeat: repeat('2026-12-02T19:30:00.000Z'),
      })
    const announce = mockSend(null)

    const response = await send('4')

    expect(response.json()).toEqual({ id: null })
    expect(find).toHaveBeenCalledTimes(2)
    expect(announce).toHaveBeenCalledOnce()
  })

  it('should send a repeating entry once when the same slot is sent twice', async () => {
    const entry = (sendAt: string) => ({
      id: 4,
      createdBy: 8,
      message: 'Doors open',
      takeoverSeconds: null,
      targets: [],
      repeat: {
        everyHours: 24,
        until: null,
        sendAt: new Date(sendAt),
        anchorAt: new Date('2026-12-01T19:30:00.000Z'),
      },
    })
    vi.spyOn(SettingsRepository.prototype, 'findAll').mockResolvedValue([])
    // the first send moved the entry to its next time
    vi.spyOn(ScheduledAnnouncementsRepository.prototype, 'findById')
      .mockResolvedValueOnce(entry('2026-12-01T19:30:00.000Z'))
      .mockResolvedValue(entry('2026-12-02T19:30:00.000Z'))
    const announce = mockSend(7)

    const first = await send('4', '2026-12-01T19:30:00.000Z')
    const second = await send('4', '2026-12-01T19:30:00.000Z')

    expect(first.statusCode).toBe(200)
    expect(first.json()).toEqual({ id: 7 })
    expect(second.statusCode).toBe(409)
    expect(second.json<ErrorBody>().code).toBe('scheduledAnnouncementMoved')
    expect(announce).toHaveBeenCalledOnce()
  })

  it('should send a repeating entry whose time is the one the list showed', async () => {
    vi.spyOn(SettingsRepository.prototype, 'findAll').mockResolvedValue([])
    vi.spyOn(
      ScheduledAnnouncementsRepository.prototype,
      'findById',
    ).mockResolvedValue({
      id: 4,
      createdBy: 8,
      message: 'Doors open',
      takeoverSeconds: null,
      targets: [],
      repeat: {
        everyHours: 24,
        until: null,
        sendAt: new Date('2026-12-01T19:30:00.000Z'),
        anchorAt: new Date('2026-12-01T19:30:00.000Z'),
      },
    })
    const announce = mockSend(7)

    // the same instant written in another offset
    const response = await send('4', '2026-12-01T20:30:00.000+01:00')

    expect(response.statusCode).toBe(200)
    expect(announce).toHaveBeenCalledExactlyOnceWith(
      'Doors open',
      null,
      expect.objectContaining({
        repeat: expect.objectContaining({
          sendAt: new Date('2026-12-01T19:30:00.000Z'),
        }) as unknown,
      }) as unknown,
      null,
    )
  })

  it('should answer 400 without the time the list showed', async () => {
    const response = await injectAs(
      sendScheduledRoute,
      { method: 'POST', url: '/scheduled/4/send', payload: {} },
      undefined,
      '/scheduled',
    )

    expect(response.statusCode).toBe(400)
  })

  it('should send what is stored when a repeating entry was edited after the read', async () => {
    const repeat = {
      everyHours: 24,
      until: null,
      sendAt: new Date('2026-12-01T19:30:00.000Z'),
      anchorAt: new Date('2026-12-01T19:30:00.000Z'),
    }
    vi.spyOn(SettingsRepository.prototype, 'findAll').mockResolvedValue([])
    vi.spyOn(ScheduledAnnouncementsRepository.prototype, 'findById')
      .mockResolvedValueOnce({
        id: 4,
        createdBy: 8,
        message: 'Doors open',
        takeoverSeconds: null,
        targets: [],
        repeat,
      })
      .mockResolvedValueOnce({
        id: 4,
        createdBy: 8,
        message: 'Doors at nine',
        takeoverSeconds: null,
        targets: [],
        repeat,
      })
    const announce = vi
      .spyOn(Notifier.prototype, 'announceWithId')
      .mockResolvedValueOnce({ outcome: 'sent', id: null })
      .mockResolvedValueOnce({ outcome: 'sent', id: 8 })

    const response = await send('4')

    expect(response.json()).toEqual({ id: 8 })
    expect(announce).toHaveBeenCalledTimes(2)
  })
})

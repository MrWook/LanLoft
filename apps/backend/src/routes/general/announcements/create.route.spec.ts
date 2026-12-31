import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { AnnouncementTargetKind } from '@repo/shared/src/api/general/announcements/announcementTargets.schema'
import ScheduledAnnouncementsRepository from '../../../db/repository/ScheduledAnnouncements'
import SettingsRepository from '../../../db/repository/Settings'
import Notifier, {
  type AnnouncementResult,
} from '../../../services/notifications/Notifier'
import {
  injectAs,
  routeConfigsOf,
} from '../../../../tests/tournament/routeHarness'
import createAnnouncementRoute from './create.route'

const post = async (payload: object) =>
  await injectAs(
    createAnnouncementRoute,
    { method: 'POST', url: '/announcements', payload },
    undefined,
    '/announcements',
  )

describe('POST /general/announcements', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2019-11-22T13:00:30.000Z'))
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  const mockSend = (
    id: number | null = 7,
    outcome: AnnouncementResult['outcome'] = 'sent',
  ) =>
    vi
      .spyOn(Notifier.prototype, 'announceWithId')
      .mockResolvedValue({ outcome, id })
  const mockResolve = (recipients: number[]) =>
    vi
      .spyOn(ScheduledAnnouncementsRepository.prototype, 'resolveRecipients')
      .mockResolvedValue(recipients)
  const mockMissing = (
    missing: { kind: AnnouncementTargetKind; id: number }[] = [],
  ) =>
    vi
      .spyOn(ScheduledAnnouncementsRepository.prototype, 'findMissingTargets')
      .mockResolvedValue(missing)
  const mockStore = (id = 12) =>
    vi
      .spyOn(ScheduledAnnouncementsRepository.prototype, 'create')
      .mockResolvedValue({ id })

  // The permission check reads the name, a renamed route would lose the permissions granted for it
  it('should need a permission and publish the announcements topic', async () => {
    expect(await routeConfigsOf(createAnnouncementRoute)).toEqual([
      {
        method: 'POST',
        config: {
          name: 'announcementsCreate',
          isPermissionNeeded: true,
          liveUpdateTopics: [LiveUpdateTopic.ANNOUNCEMENTS],
        },
      },
    ])
  })

  it('should send the trimmed message to everyone at once without a time', async () => {
    mockMissing()
    const send = mockSend(7)

    const response = await post({ message: '  Pizza ist da  ' })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ id: 7, scheduledId: null })
    expect(send).toHaveBeenCalledExactlyOnceWith(
      'Pizza ist da',
      null,
      undefined,
      undefined,
    )
  })

  it('should pass the takeover seconds of a public announcement on', async () => {
    mockMissing()
    const send = mockSend(7)

    const response = await post({ message: 'Pizza', takeoverSeconds: 120 })

    expect(response.statusCode).toBe(200)
    expect(send).toHaveBeenCalledExactlyOnceWith('Pizza', null, undefined, 120)
  })

  it.each([20, 601])(
    'should refuse %s seconds of takeover',
    async (seconds) => {
      const send = mockSend()

      const response = await post({
        message: 'Pizza',
        takeoverSeconds: seconds,
      })

      expect(response.statusCode).toBe(400)
      expect(send).not.toHaveBeenCalled()
    },
  )

  it.each([
    ['users', { userIds: [3] }],
    [
      'a target',
      { targets: [{ kind: AnnouncementTargetKind.TOURNAMENT, id: 2 }] },
    ],
  ])('should refuse a takeover aimed at %s with 400', async (_name, aim) => {
    const send = mockSend()
    const store = mockStore()

    const response = await post({
      message: 'Pizza',
      takeoverSeconds: 60,
      sendAt: '2019-11-22T14:00:00.000Z',
      ...aim,
    })

    expect(response.statusCode).toBe(400)
    expect(response.json<{ code: string }>().code).toBe(
      'announcementTakeoverTargeted',
    )
    expect(send).not.toHaveBeenCalled()
    expect(store).not.toHaveBeenCalled()
  })

  it('should store the takeover seconds of a scheduled announcement', async () => {
    mockMissing()
    const store = mockStore(12)

    await post({
      message: 'Später',
      takeoverSeconds: 300,
      sendAt: '2019-11-22T14:00:00.000Z',
    })

    expect(store).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ takeoverSeconds: 300 }),
      [],
    )
  })

  it('should send to the given users as targets of the kind user', async () => {
    mockMissing()
    const resolve = mockResolve([3, 5])
    const send = mockSend(9)

    const response = await post({
      message: 'Deine Pizza ist fertig',
      userIds: [3, 5],
    })

    expect(response.json()).toEqual({ id: 9, scheduledId: null })
    expect(resolve).toHaveBeenCalledExactlyOnceWith([
      { kind: AnnouncementTargetKind.USER, id: 3 },
      { kind: AnnouncementTargetKind.USER, id: 5 },
    ])
    expect(send).toHaveBeenCalledExactlyOnceWith(
      'Deine Pizza ist fertig',
      [3, 5],
      undefined,
    )
  })

  it('should send to the members of the targets at once', async () => {
    const missing = mockMissing()
    mockResolve([4])
    const send = mockSend(9)

    await post({
      message: 'Finale',
      userIds: [3],
      targets: [{ kind: AnnouncementTargetKind.TOURNAMENT, id: 2 }],
    })

    expect(missing).toHaveBeenCalledExactlyOnceWith([
      { kind: AnnouncementTargetKind.USER, id: 3 },
      { kind: AnnouncementTargetKind.TOURNAMENT, id: 2 },
    ])
    expect(send).toHaveBeenCalledExactlyOnceWith('Finale', [4], undefined)
  })

  it('should accept the targets of a table, an area and a game', async () => {
    const targets = [
      { kind: AnnouncementTargetKind.SEATING_TABLE, id: 5 },
      { kind: AnnouncementTargetKind.SEATING_AREA, id: 6 },
      { kind: AnnouncementTargetKind.GAME, id: 7 },
    ]
    mockMissing()
    const resolve = mockResolve([8])
    const send = mockSend(9)

    const response = await post({ message: 'Aufbau', targets })

    expect(response.statusCode).toBe(200)
    expect(resolve).toHaveBeenCalledExactlyOnceWith(targets)
    expect(send).toHaveBeenCalledExactlyOnceWith('Aufbau', [8], undefined)
  })

  it('should refuse a game that is gone', async () => {
    mockMissing([{ kind: AnnouncementTargetKind.GAME, id: 404 }])
    const send = mockSend()
    const store = mockStore()

    const response = await post({
      message: 'Spiel',
      targets: [{ kind: AnnouncementTargetKind.GAME, id: 404 }],
    })

    expect(response.statusCode).toBe(400)
    expect(response.json()).toMatchObject({
      code: 'announcementRecipientNotFound',
    })
    expect(send).not.toHaveBeenCalled()
    expect(store).not.toHaveBeenCalled()
  })

  it.each([
    ['in the past', '2019-11-22T12:00:00.000Z'],
    ['in the current minute', '2019-11-22T13:00:59.000Z'],
  ])('should send at once when the time is %s', async (_name, sendAt) => {
    mockMissing()
    const send = mockSend(7)
    const store = mockStore()

    const response = await post({ message: 'Jetzt', sendAt })

    expect(response.json()).toEqual({ id: 7, scheduledId: null })
    expect(send).toHaveBeenCalledOnce()
    expect(store).not.toHaveBeenCalled()
  })

  it('should store an announcement with a time after the current minute and push nothing', async () => {
    mockMissing()
    const send = mockSend()
    const store = mockStore(12)

    const response = await post({
      message: ' Später ',
      sendAt: '2019-11-22T14:00:00.000Z',
      targets: [{ kind: AnnouncementTargetKind.PERMISSION_GROUP, id: 2 }],
    })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ id: null, scheduledId: 12 })
    expect(store).toHaveBeenCalledExactlyOnceWith(
      {
        message: 'Später',
        sendAt: new Date('2019-11-22T14:00:00.000Z'),
        takeoverSeconds: undefined,
        createdAt: new Date('2019-11-22T13:00:30.000Z'),
        createdBy: 5,
      },
      [{ kind: AnnouncementTargetKind.PERMISSION_GROUP, id: 2 }],
    )
    expect(send).not.toHaveBeenCalled()
  })

  it('should store the repeat of a scheduled announcement', async () => {
    mockMissing()
    const store = mockStore(12)

    const response = await post({
      message: 'Später',
      sendAt: '2019-11-22T14:00:00.000Z',
      repeatEveryHours: 24,
      repeatUntil: '2019-11-24T14:00:00.000Z',
    })

    expect(response.statusCode).toBe(200)
    expect(store).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        repeatEveryHours: 24,
        repeatUntil: new Date('2019-11-24T14:00:00.000Z'),
        repeatAnchorAt: new Date('2019-11-22T14:00:00.000Z'),
      }),
      [],
    )
  })

  it('should refuse a repeat without any end with 422', async () => {
    mockMissing()
    const store = mockStore()
    vi.spyOn(SettingsRepository.prototype, 'findAll').mockResolvedValue([])

    const response = await post({
      message: 'Später',
      sendAt: '2019-11-22T14:00:00.000Z',
      repeatEveryHours: 24,
    })

    expect(response.statusCode).toBe(422)
    expect(response.json()).toMatchObject({
      code: 'scheduledAnnouncementNoEnd',
    })
    expect(store).not.toHaveBeenCalled()
  })

  it('should refuse an end before the first send with 400', async () => {
    mockMissing()
    const store = mockStore()

    const response = await post({
      message: 'Später',
      sendAt: '2019-11-22T14:00:00.000Z',
      repeatEveryHours: 6,
      repeatUntil: '2019-11-22T13:30:00.000Z',
    })

    expect(response.statusCode).toBe(400)
    expect(store).not.toHaveBeenCalled()
  })

  it.each([
    ['now', {}],
    ['later', { sendAt: '2019-11-22T14:00:00.000Z' }],
  ])(
    'should refuse a target that does not exist when sending %s',
    async (_name, when) => {
      mockMissing([{ kind: AnnouncementTargetKind.SEATING_PLAN, id: 404 }])
      const send = mockSend()
      const store = mockStore()

      const response = await post({
        message: 'Plan',
        targets: [{ kind: AnnouncementTargetKind.SEATING_PLAN, id: 404 }],
        ...when,
      })

      expect(response.statusCode).toBe(400)
      expect(response.json()).toMatchObject({
        code: 'announcementRecipientNotFound',
      })
      expect(send).not.toHaveBeenCalled()
      expect(store).not.toHaveBeenCalled()
    },
  )

  it('should refuse when the recipients are gone by the time it is stored', async () => {
    mockMissing()
    mockResolve([3])
    mockSend(null, 'recipientGone')

    const response = await post({ message: 'Hallo', userIds: [3] })

    expect(response.statusCode).toBe(400)
    expect(response.json()).toMatchObject({
      code: 'announcementRecipientNotFound',
    })
  })

  it('should answer 200 without an id when the targets have nobody', async () => {
    mockMissing()
    mockResolve([])
    const send = mockSend()
    vi.spyOn(
      ScheduledAnnouncementsRepository.prototype,
      'remove',
    ).mockResolvedValue(true)

    const response = await post({
      message: 'Leer',
      targets: [{ kind: AnnouncementTargetKind.PERMISSION_GROUP, id: 2 }],
    })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ id: null, scheduledId: null })
    expect(send).not.toHaveBeenCalled()
  })

  it('should answer 500 when storing the announcement failed', async () => {
    mockMissing()
    mockSend(null, 'failed')

    const response = await post({ message: 'Hallo' })

    expect(response.statusCode).toBe(500)
    expect(response.json()).toMatchObject({ code: 'serverError' })
  })

  it('should answer 401 without a user when scheduling', async () => {
    mockMissing()
    const response = await injectAs(
      createAnnouncementRoute,
      {
        method: 'POST',
        url: '/announcements',
        payload: { message: 'x', sendAt: '2019-11-22T14:00:00.000Z' },
      },
      null,
      '/announcements',
    )

    expect(response.statusCode).toBe(401)
  })

  it.each([
    ['the same user twice', { userIds: [3, 3] }],
    ['a user id that is no number', { userIds: ['anna'] }],
    ['an unknown kind', { targets: [{ kind: 'team', id: 1 }] }],
    [
      'the same target twice',
      {
        targets: [
          { kind: 'tournament', id: 1 },
          { kind: 'tournament', id: 1 },
        ],
      },
    ],
    ['a time that is no date', { sendAt: 'tomorrow' }],
  ])('should reject %s', async (_name, extra) => {
    const send = mockSend()

    const response = await post({ message: 'Deine Pizza', ...extra })

    expect(response.statusCode).toBe(400)
    expect(send).not.toHaveBeenCalled()
  })

  it('should accept 280 characters', async () => {
    mockMissing()
    mockSend(8)

    const response = await post({ message: 'x'.repeat(280) })

    expect(response.statusCode).toBe(200)
  })

  it.each([
    ['an empty message', ''],
    ['only whitespace', '   \n '],
    ['281 characters', 'x'.repeat(281)],
  ])('should reject %s', async (_name, message) => {
    const send = mockSend()

    const response = await post({ message })

    expect(response.statusCode).toBe(400)
    expect(send).not.toHaveBeenCalled()
  })
})

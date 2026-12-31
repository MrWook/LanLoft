import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { AnnouncementTargetKind } from '@repo/shared/src/api/general/announcements/announcementTargets.schema'
import ScheduledAnnouncementsRepository from '../../../../db/repository/ScheduledAnnouncements'
import SettingsRepository from '../../../../db/repository/Settings'
import {
  injectAs,
  routeConfigsOf,
} from '../../../../../tests/tournament/routeHarness'
import { ANNOUNCEMENT_LATE_GRACE_MS } from '../../../../helper/AnnouncementScheduler'
import editScheduledRoute from './edit.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

const SEND_AT = '2019-11-22T18:00:00.000Z'
// the edits below aim at SEND_AT, a time still ahead
const NOW = new Date('2019-11-22T12:00:00.000Z')

// The time the form was loaded with; a body of a spec names its own to stand for a form opened at another time.
const EXPECTED_SEND_AT = '2019-11-22T17:00:00.000Z'

const put = async (id: string, payload: object) =>
  await injectAs(
    editScheduledRoute,
    {
      method: 'PUT',
      url: `/scheduled/${id}`,
      payload: { expectedSendAt: EXPECTED_SEND_AT, ...payload },
    },
    undefined,
    '/scheduled',
  )

describe('PUT /admin/announcements/scheduled/:id', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(NOW)
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  const mockMissing = (
    missing: { kind: AnnouncementTargetKind; id: number }[] = [],
  ) =>
    vi
      .spyOn(ScheduledAnnouncementsRepository.prototype, 'findMissingTargets')
      .mockResolvedValue(missing)
  const mockUpdate = (result: 'updated' | 'notFound' | 'moved' = 'updated') =>
    vi
      .spyOn(ScheduledAnnouncementsRepository.prototype, 'update')
      .mockResolvedValue(result)

  it('should need its own permission and publish the announcements topic', async () => {
    expect(await routeConfigsOf(editScheduledRoute)).toEqual([
      {
        method: 'PUT',
        config: {
          name: 'announcementsScheduledEdit',
          isPermissionNeeded: true,
          liveUpdateTopics: [LiveUpdateTopic.ANNOUNCEMENTS],
        },
      },
    ])
  })

  it('should replace the trimmed message, the time and the targets, the users among them', async () => {
    mockMissing()
    const update = mockUpdate()

    const response = await put('4', {
      message: '  Doors open later ',
      userIds: [3, 5],
      targets: [
        { kind: AnnouncementTargetKind.TOURNAMENT, id: 2 },
        { kind: AnnouncementTargetKind.USER, id: 3 },
      ],
      sendAt: SEND_AT,
    })

    expect(response.statusCode).toBe(200)
    expect(update).toHaveBeenCalledExactlyOnceWith(
      4,
      {
        message: 'Doors open later',
        sendAt: new Date(SEND_AT),
        takeoverSeconds: null,
        repeatEveryHours: null,
        repeatUntil: null,
        repeatAnchorAt: null,
      },
      [
        { kind: AnnouncementTargetKind.USER, id: 3 },
        { kind: AnnouncementTargetKind.USER, id: 5 },
        { kind: AnnouncementTargetKind.TOURNAMENT, id: 2 },
      ],
      new Date(EXPECTED_SEND_AT),
    )
  })

  it('should store the takeover seconds of a public entry', async () => {
    mockMissing()
    const update = mockUpdate()

    const response = await put('4', {
      message: 'x',
      sendAt: SEND_AT,
      takeoverSeconds: 120,
    })

    expect(response.statusCode).toBe(200)
    expect(update).toHaveBeenCalledExactlyOnceWith(
      4,
      {
        message: 'x',
        sendAt: new Date(SEND_AT),
        takeoverSeconds: 120,
        repeatEveryHours: null,
        repeatUntil: null,
        repeatAnchorAt: null,
      },
      [],
      new Date(EXPECTED_SEND_AT),
    )
  })

  it('should edit the next send of a series and keep its rhythm and end', async () => {
    mockMissing()
    const update = mockUpdate()

    const response = await put('4', {
      message: 'x',
      sendAt: SEND_AT,
      repeatEveryHours: 6,
      repeatUntil: '2019-11-24T12:00:00.000Z',
    })

    expect(response.statusCode).toBe(200)
    expect(update).toHaveBeenCalledExactlyOnceWith(
      4,
      {
        message: 'x',
        sendAt: new Date(SEND_AT),
        takeoverSeconds: null,
        repeatEveryHours: 6,
        repeatUntil: new Date('2019-11-24T12:00:00.000Z'),
        // the time set in the edit is the anchor of the repeats
        repeatAnchorAt: new Date(SEND_AT),
      },
      [],
      new Date(EXPECTED_SEND_AT),
    )
  })

  it('should refuse an end before the first send with 400', async () => {
    mockMissing()
    const update = mockUpdate()

    const response = await put('4', {
      message: 'x',
      sendAt: SEND_AT,
      repeatEveryHours: 6,
      repeatUntil: '2019-11-22T17:00:00.000Z',
    })

    expect(response.statusCode).toBe(400)
    expect(update).not.toHaveBeenCalled()
  })

  it('should refuse a repeat without any end with 422', async () => {
    mockMissing()
    const update = mockUpdate()
    vi.spyOn(SettingsRepository.prototype, 'findAll').mockResolvedValue([])

    const response = await put('4', {
      message: 'x',
      sendAt: SEND_AT,
      repeatEveryHours: 24,
    })

    expect(response.statusCode).toBe(422)
    expect(response.json<ErrorBody>()).toMatchObject({
      code: 'scheduledAnnouncementNoEnd',
    })
    expect(update).not.toHaveBeenCalled()
  })

  it('should refuse a one-off time later than the grace of the scheduler with 422', async () => {
    mockMissing()
    const update = mockUpdate()

    const response = await put('4', {
      message: 'x',
      sendAt: new Date(
        NOW.getTime() - ANNOUNCEMENT_LATE_GRACE_MS - 1000,
      ).toISOString(),
    })

    expect(response.statusCode).toBe(422)
    expect(response.json<ErrorBody>()).toMatchObject({
      code: 'scheduledAnnouncementTooLate',
    })
    expect(update).not.toHaveBeenCalled()
  })

  it('should keep a one-off time in the past within the grace, which goes out at the next run', async () => {
    mockMissing()
    const update = mockUpdate()

    const response = await put('4', {
      message: 'x',
      sendAt: new Date(
        NOW.getTime() - ANNOUNCEMENT_LATE_GRACE_MS,
      ).toISOString(),
    })

    expect(response.statusCode).toBe(200)
    expect(update).toHaveBeenCalledOnce()
  })

  it('should keep a repeating time long past, which only moves on to its next time', async () => {
    mockMissing()
    const update = mockUpdate()

    const response = await put('4', {
      message: 'x',
      sendAt: '2019-11-22T06:00:00.000Z',
      repeatEveryHours: 6,
      repeatUntil: '2019-11-24T12:00:00.000Z',
    })

    expect(response.statusCode).toBe(200)
    expect(update).toHaveBeenCalledOnce()
  })

  it('should refuse a takeover with targets with 400', async () => {
    mockMissing()
    const update = mockUpdate()

    const response = await put('4', {
      message: 'x',
      userIds: [3],
      sendAt: SEND_AT,
      takeoverSeconds: 120,
    })

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe('announcementTakeoverTargeted')
    expect(update).not.toHaveBeenCalled()
  })

  it('should send it to everyone without targets', async () => {
    const missing = mockMissing()
    const update = mockUpdate()

    const response = await put('4', { message: 'x', sendAt: SEND_AT })

    expect(response.statusCode).toBe(200)
    expect(missing).not.toHaveBeenCalled()
    expect(update).toHaveBeenCalledWith(
      4,
      expect.anything(),
      [],
      new Date(EXPECTED_SEND_AT),
    )
  })

  it('should refuse a target that does not exist', async () => {
    mockMissing([{ kind: AnnouncementTargetKind.TOURNAMENT, id: 2 }])
    const update = mockUpdate()

    const response = await put('4', {
      message: 'x',
      targets: [{ kind: AnnouncementTargetKind.TOURNAMENT, id: 2 }],
      sendAt: SEND_AT,
    })

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe(
      'announcementRecipientNotFound',
    )
    expect(update).not.toHaveBeenCalled()
  })

  it('should answer 404 for one that was sent or deleted meanwhile', async () => {
    mockUpdate('notFound')

    const response = await put('4', { message: 'x', sendAt: SEND_AT })

    expect(response.statusCode).toBe(404)
    expect(response.json<ErrorBody>().code).toBe('notFound')
  })

  // A daily entry whose form was opened before the scheduler sent it and moved it to the next day: saving the form's
  // time would put the sent slot back, and the next run would send it again.
  it('should refuse with 409 an entry whose time moved since the form was loaded', async () => {
    mockMissing()
    const update = mockUpdate('moved')

    const response = await put('4', {
      message: 'x',
      sendAt: SEND_AT,
      expectedSendAt: SEND_AT,
      repeatEveryHours: 24,
      repeatUntil: '2019-11-24T12:00:00.000Z',
    })

    expect(response.statusCode).toBe(409)
    expect(response.json<ErrorBody>().code).toBe('scheduledAnnouncementMoved')
    expect(update).toHaveBeenCalledWith(
      4,
      expect.objectContaining({ sendAt: new Date(SEND_AT) }) as unknown,
      [],
      new Date(SEND_AT),
    )
  })

  it.each([
    ['without a time', { message: 'x' }],
    [
      'without the time the form was loaded with',
      { message: 'x', sendAt: SEND_AT, expectedSendAt: undefined },
    ],
    ['with a blank message', { message: '   ', sendAt: SEND_AT }],
  ])('should reject a body %s', async (_name, payload) => {
    const update = mockUpdate()

    const response = await put('4', payload)

    expect(response.statusCode).toBe(400)
    expect(update).not.toHaveBeenCalled()
  })
})

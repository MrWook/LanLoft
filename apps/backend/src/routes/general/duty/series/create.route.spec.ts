import { beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { ErrorCodes } from '../../../../fastify/errors/customErrors'
import DutyShiftsRepository from '../../../../db/repository/DutyShifts'
import SettingsRepository from '../../../../db/repository/Settings'
import { isAudited } from '../../../../services/auditLog/summarizeChange'
import {
  injectAs,
  routeConfigsOf,
} from '../../../../../tests/tournament/routeHarness'
import createSeriesRoute from './create.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

// The party runs from 2026-11-20 to 2026-11-22 in Berlin, i.e. until 2026-11-22T23:00Z
const validBody = {
  title: ' Entrance desk ',
  note: ' Cash box ',
  firstStart: '2026-11-20T08:00:00.000Z',
  lastStart: '2026-11-20T20:00:00.000Z',
  durationMinutes: 240,
  intervalMinutes: 240,
}

const post = (payload: object) =>
  injectAs(
    createSeriesRoute,
    { method: 'POST', url: '/general/duty/series', payload },
    undefined,
    '/general/duty/series',
  )

describe('POST /general/duty/series', () => {
  let createMock: MockInstance<DutyShiftsRepository['createSeries']>

  beforeEach(() => {
    vi.spyOn(SettingsRepository.prototype, 'findAll').mockResolvedValue([
      { name: 'lanPartyStart', value: '2026-11-20' },
      { name: 'lanPartyEnd', value: '2026-11-22' },
      { name: 'timeZone', value: 'Europe/Berlin' },
    ])
    createMock = vi
      .spyOn(DutyShiftsRepository.prototype, 'createSeries')
      .mockResolvedValue(4)
  })

  it('should need the dutySeriesCreate permission and publish the duty topic', async () => {
    expect(await routeConfigsOf(createSeriesRoute)).toEqual([
      {
        method: 'POST',
        config: {
          name: 'dutySeriesCreate',
          isPermissionNeeded: true,
          liveUpdateTopics: [LiveUpdateTopic.DUTY],
        },
      },
    ])
  })

  it('should write one audit entry', async () => {
    const routes = await routeConfigsOf(createSeriesRoute)

    // the audit hook writes one row per request of an audited route, and the route is the only one
    expect(
      routes.map((route) =>
        isAudited(String(route.method), route.config ?? {}),
      ),
    ).toEqual([true])
  })

  it('should create the shifts of a series in one call', async () => {
    const response = await post(validBody)

    expect(response.statusCode).toBe(201)
    expect(response.json()).toEqual({ seriesId: 4, count: 4 })
    expect(createMock).toHaveBeenCalledExactlyOnceWith(
      {
        title: 'Entrance desk',
        note: 'Cash box',
        firstStart: new Date(validBody.firstStart),
        lastStart: new Date(validBody.lastStart),
        durationMinutes: 240,
        intervalMinutes: 240,
      },
      expect.arrayContaining([
        {
          start: new Date('2026-11-20T08:00:00.000Z'),
          end: new Date('2026-11-20T12:00:00.000Z'),
        },
      ]) as unknown,
    )
  })

  it('should accept 100 shifts and refuse 101', async () => {
    // 100 shifts of 15 minutes from 2026-11-20T00:00 (Berlin 01:00) fit into the party
    const first = new Date('2026-11-20T00:00:00.000Z')
    const at = (index: number) =>
      new Date(first.getTime() + index * 15 * 60_000).toISOString()
    const body = {
      ...validBody,
      firstStart: first.toISOString(),
      durationMinutes: 15,
      intervalMinutes: 15,
    }

    const accepted = await post({ ...body, lastStart: at(99) })
    const refused = await post({ ...body, lastStart: at(100) })

    expect(accepted.statusCode).toBe(201)
    expect(accepted.json()).toEqual({ seriesId: 4, count: 100 })
    expect(refused.statusCode).toBe(400)
    expect(refused.json<ErrorBody>().code).toBe(ErrorCodes.dutySeriesInvalid)
    expect(createMock).toHaveBeenCalledTimes(1)
  })

  it('should refuse a series past the end of the party', async () => {
    // the last shift would end at 2026-11-23T00:00Z, an hour after the party
    const response = await post({
      ...validBody,
      firstStart: '2026-11-22T20:00:00.000Z',
      lastStart: '2026-11-22T20:00:00.000Z',
      durationMinutes: 240,
    })

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe(ErrorCodes.dutySeriesInvalid)
    expect(createMock).not.toHaveBeenCalled()
  })

  it('should accept a last shift that ends exactly at the end of the party', async () => {
    const response = await post({
      ...validBody,
      firstStart: '2026-11-22T19:00:00.000Z',
      lastStart: '2026-11-22T19:00:00.000Z',
    })

    expect(response.statusCode).toBe(201)
  })

  it('should refuse a last start before the first', async () => {
    const response = await post({
      ...validBody,
      lastStart: '2026-11-20T07:00:00.000Z',
    })

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe(ErrorCodes.dutySeriesInvalid)
    expect(createMock).not.toHaveBeenCalled()
  })

  it('should refuse a series while the party dates are unset', async () => {
    vi.spyOn(SettingsRepository.prototype, 'findAll').mockResolvedValue([
      { name: 'timeZone', value: 'Europe/Berlin' },
    ])

    const response = await post(validBody)

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe(ErrorCodes.dutySeriesInvalid)
  })

  it('should create a series without a note', async () => {
    await post({ ...validBody, note: '  ' })

    expect(createMock).toHaveBeenCalledWith(
      expect.objectContaining({ note: null }),
      expect.anything() as unknown,
    )
  })
})

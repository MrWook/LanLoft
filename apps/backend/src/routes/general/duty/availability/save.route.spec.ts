import { beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { ErrorCodes } from '../../../../fastify/errors/customErrors'
import DutyAvailabilityRepository from '../../../../db/repository/DutyAvailability'
import SettingsRepository from '../../../../db/repository/Settings'
import {
  injectAs,
  routeConfigsOf,
} from '../../../../../tests/tournament/routeHarness'
import saveRoute from './save.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

const range = (start: string, end: string, note: string | null = null) => ({
  start: `2026-11-20T${start}:00.000Z`,
  end: `2026-11-20T${end}:00.000Z`,
  note,
})

const put = (payload: object) =>
  injectAs(
    saveRoute,
    { method: 'PUT', url: '/general/duty/availability', payload },
    undefined,
    '/general/duty/availability',
  )

// The party runs from 2026-11-20 to 2026-11-22 in Berlin, i.e. from 2026-11-19T23:00Z to 2026-11-22T23:00Z
describe('PUT /general/duty/availability', () => {
  let replaceMock: MockInstance<DutyAvailabilityRepository['replace']>

  beforeEach(() => {
    vi.spyOn(SettingsRepository.prototype, 'findAll').mockResolvedValue([
      { name: 'lanPartyStart', value: '2026-11-20' },
      { name: 'lanPartyEnd', value: '2026-11-22' },
      { name: 'timeZone', value: 'Europe/Berlin' },
    ])
    replaceMock = vi
      .spyOn(DutyAvailabilityRepository.prototype, 'replace')
      .mockResolvedValue()
    vi.spyOn(DutyAvailabilityRepository.prototype, 'findOwn').mockResolvedValue(
      { ranges: [range('08:00', '10:00', 'Bar')], preferences: 'Bar' },
    )
  })

  it('should need the dutyAvailabilityEdit permission and publish the duty topic', async () => {
    expect(await routeConfigsOf(saveRoute)).toEqual([
      {
        method: 'PUT',
        config: {
          name: 'dutyAvailabilityEdit',
          isPermissionNeeded: true,
          liveUpdateTopics: [LiveUpdateTopic.DUTY],
        },
      },
    ])
  })

  it('should save and return the own ranges and text', async () => {
    const response = await put({
      ranges: [range('08:00', '10:00', ' Bar ')],
      preferences: ' Bar ',
    })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({
      ranges: [range('08:00', '10:00', 'Bar')],
      preferences: 'Bar',
    })
    expect(replaceMock).toHaveBeenCalledWith(
      5,
      [range('08:00', '10:00', 'Bar')],
      'Bar',
    )
  })

  it('should clear the ranges with an empty list', async () => {
    const response = await put({ ranges: [], preferences: '' })

    expect(response.statusCode).toBe(200)
    expect(replaceMock).toHaveBeenCalledWith(5, [], '')
  })

  it('should accept abutting ranges', async () => {
    const response = await put({
      ranges: [range('08:00', '12:00'), range('12:00', '14:30')],
      preferences: '',
    })

    expect(response.statusCode).toBe(200)
  })

  it.each([
    ['overlapping ranges', [range('08:00', '12:00'), range('11:30', '14:00')]],
    [
      'ranges that are not sorted',
      [range('12:00', '14:00'), range('08:00', '10:00')],
    ],
    ['a range that ends before it starts', [range('12:00', '10:00')]],
    ['a range without a length', [range('10:00', '10:00')]],
    ['a start off the half hour', [range('08:15', '10:00')]],
    ['an end off the half hour', [range('08:00', '10:45')]],
    [
      'a range before the party',
      [
        {
          start: '2026-11-19T22:00:00.000Z',
          end: '2026-11-20T01:00:00.000Z',
          note: null,
        },
      ],
    ],
    [
      'a range after the party',
      [
        {
          start: '2026-11-22T22:00:00.000Z',
          end: '2026-11-23T00:00:00.000Z',
          note: null,
        },
      ],
    ],
  ])('should refuse %s with 400 dutyAvailabilityInvalid', async (_, ranges) => {
    const response = await put({ ranges, preferences: '' })

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe(
      ErrorCodes.dutyAvailabilityInvalid,
    )
    expect(replaceMock).not.toHaveBeenCalled()
  })

  it('should refuse a range when the party has no dates', async () => {
    vi.spyOn(SettingsRepository.prototype, 'findAll').mockResolvedValue([])

    const response = await put({
      ranges: [range('08:00', '10:00')],
      preferences: '',
    })

    expect(response.statusCode).toBe(400)
  })

  it('should refuse more than 50 ranges, a long note and a long text', async () => {
    const many = Array.from({ length: 51 }, (_, index) =>
      range('08:00', '09:00', String(index)),
    )

    expect((await put({ ranges: many, preferences: '' })).statusCode).toBe(400)
    expect(
      (
        await put({
          ranges: [range('08:00', '09:00', 'x'.repeat(101))],
          preferences: '',
        })
      ).statusCode,
    ).toBe(400)
    expect(
      (await put({ ranges: [], preferences: 'x'.repeat(301) })).statusCode,
    ).toBe(400)
  })
})

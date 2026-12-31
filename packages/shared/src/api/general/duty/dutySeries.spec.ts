import { describe, expect, it } from 'vitest'
import {
  buildSeriesShifts,
  DUTY_SERIES_MAX_SHIFTS,
  type DutySeriesInput,
} from './dutySeries'

const zone = 'Europe/Berlin'
const series = (
  overrides: Partial<DutySeriesInput> &
    Pick<DutySeriesInput, 'firstStart' | 'lastStart'>,
): DutySeriesInput => ({
  title: 'Door',
  note: null,
  durationMinutes: 240,
  intervalMinutes: 240,
  ...overrides,
})
const at = (iso: string): Date => new Date(iso)

describe('buildSeriesShifts', () => {
  it('builds every four hours from Friday 18:00 to Sunday 10:00', () => {
    const shifts = buildSeriesShifts(
      series({
        firstStart: at('2026-06-05T16:00:00Z'),
        lastStart: at('2026-06-07T08:00:00Z'),
      }),
      zone,
    )
    expect(shifts).toHaveLength(11)
    expect(shifts.at(0)?.start.toISOString()).toBe('2026-06-05T16:00:00.000Z')
    expect(shifts.at(-1)?.start.toISOString()).toBe('2026-06-07T08:00:00.000Z')
  })

  it('builds back to back', () => {
    const shifts = buildSeriesShifts(
      series({
        firstStart: at('2026-06-05T16:00:00Z'),
        lastStart: at('2026-06-05T22:00:00Z'),
      }),
      zone,
    )
    expect(
      shifts.map((s) => [s.start.toISOString(), s.end.toISOString()]),
    ).toEqual([
      ['2026-06-05T16:00:00.000Z', '2026-06-05T20:00:00.000Z'],
      ['2026-06-05T20:00:00.000Z', '2026-06-06T00:00:00.000Z'],
    ])
  })

  it('stops at the last start on the grid', () => {
    const shifts = buildSeriesShifts(
      series({
        firstStart: at('2026-06-05T16:00:00Z'),
        lastStart: at('2026-06-05T23:00:00Z'),
      }),
      zone,
    )
    expect(shifts.at(-1)?.start.toISOString()).toBe('2026-06-05T20:00:00.000Z')
    expect(shifts).toHaveLength(2)
  })

  it('keeps the wall-clock time across the DST change', () => {
    const shifts = buildSeriesShifts(
      series({
        firstStart: at('2026-10-24T06:00:00Z'),
        lastStart: at('2026-10-26T07:00:00Z'),
        durationMinutes: 60,
        intervalMinutes: 1440,
      }),
      zone,
    )
    expect(shifts.map((s) => s.start.toISOString())).toEqual([
      '2026-10-24T06:00:00.000Z',
      '2026-10-25T07:00:00.000Z',
      '2026-10-26T07:00:00.000Z',
    ])
  })

  it('builds one shift when first equals last', () => {
    const start = at('2026-06-05T16:00:00Z')
    expect(
      buildSeriesShifts(series({ firstStart: start, lastStart: start }), zone),
    ).toEqual([{ start, end: at('2026-06-05T20:00:00Z') }])
  })

  it('builds nothing when the last start is before the first', () => {
    expect(
      buildSeriesShifts(
        series({
          firstStart: at('2026-06-05T16:00:00Z'),
          lastStart: at('2026-06-05T15:00:00Z'),
        }),
        zone,
      ),
    ).toEqual([])
  })

  it('stops one past the maximum for a far-future last start', () => {
    const shifts = buildSeriesShifts(
      series({
        firstStart: at('2026-06-05T16:00:00Z'),
        lastStart: at('2126-06-05T16:00:00Z'),
        intervalMinutes: 15,
      }),
      zone,
    )
    expect(shifts).toHaveLength(DUTY_SERIES_MAX_SHIFTS + 1)
  })

  it.each([
    ['October night', '2026-10-24T22:00:00Z', '2026-10-25T12:00:00Z'],
    ['March night', '2026-03-28T22:00:00Z', '2026-03-29T10:00:00Z'],
  ])(
    'keeps back to back shifts abutting across the %s',
    (_name, first, last) => {
      const shifts = buildSeriesShifts(
        series({ firstStart: at(first), lastStart: at(last) }),
        zone,
      )
      expect(shifts.length).toBeGreaterThan(2)
      shifts.slice(0, -1).forEach((shift, index) => {
        expect(shift.end.getTime()).toBe(shifts.at(index + 1)?.start.getTime())
      })
    },
  )

  it('ends the shifts on the wall clock across the October night', () => {
    const shifts = buildSeriesShifts(
      series({
        firstStart: at('2026-10-24T22:00:00Z'),
        lastStart: at('2026-10-25T06:00:00Z'),
      }),
      zone,
    )
    expect(
      shifts.map((s) => [s.start.toISOString(), s.end.toISOString()]),
    ).toEqual([
      ['2026-10-24T22:00:00.000Z', '2026-10-25T03:00:00.000Z'],
      ['2026-10-25T03:00:00.000Z', '2026-10-25T07:00:00.000Z'],
    ])
  })
})

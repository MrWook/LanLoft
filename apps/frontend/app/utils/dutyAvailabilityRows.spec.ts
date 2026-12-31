import { describe, expect, it } from 'vitest'
import { toRanges, toRows } from './dutyAvailabilityRows'

const berlin = 'Europe/Berlin'

describe('dutyAvailabilityRows', () => {
  it('splits a range at the midnight of the zone and merges it back', () => {
    // 23:00 to 01:00 in Berlin in October
    const ranges = [
      {
        start: '2026-10-17T21:00:00.000Z',
        end: '2026-10-17T23:00:00.000Z',
        note: 'late',
      },
    ]

    const rows = toRows(ranges, berlin)

    expect(rows).toEqual([
      { day: '2026-10-17', start: 1380, end: 1440, note: 'late' },
      { day: '2026-10-18', start: 0, end: 60, note: 'late' },
    ])
    expect(toRanges(rows, berlin)).toEqual(ranges)
  })

  it('gives no row on the day after a range that ends at midnight', () => {
    const rows = toRows(
      [
        {
          start: '2026-10-17T20:00:00.000Z',
          end: '2026-10-17T22:00:00.000Z',
          note: null,
        },
      ],
      berlin,
    )

    expect(rows).toEqual([
      { day: '2026-10-17', start: 1320, end: 1440, note: '' },
    ])
  })

  it('turns a row that ends at 24:00 into the midnight of the next day', () => {
    expect(
      toRanges(
        [{ day: '2026-10-17', start: 1320, end: 1440, note: '' }],
        berlin,
      ),
    ).toEqual([
      {
        start: '2026-10-17T20:00:00.000Z',
        end: '2026-10-17T22:00:00.000Z',
        note: null,
      },
    ])
  })

  it('merges abutting rows with the same note only, sorted', () => {
    const ranges = toRanges(
      [
        { day: '2026-10-17', start: 600, end: 720, note: 'a' },
        { day: '2026-10-17', start: 480, end: 600, note: ' a ' },
        { day: '2026-10-17', start: 720, end: 780, note: 'b' },
        { day: '2026-10-17', start: 780, end: 840, note: '' },
      ],
      berlin,
    )

    expect(ranges).toEqual([
      {
        start: '2026-10-17T06:00:00.000Z',
        end: '2026-10-17T10:00:00.000Z',
        note: 'a',
      },
      {
        start: '2026-10-17T10:00:00.000Z',
        end: '2026-10-17T11:00:00.000Z',
        note: 'b',
      },
      {
        start: '2026-10-17T11:00:00.000Z',
        end: '2026-10-17T12:00:00.000Z',
        note: null,
      },
    ])
  })
})

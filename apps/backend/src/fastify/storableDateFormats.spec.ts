import { describe, expect, it } from 'vitest'
import { isStorableDate, isStorableDateTime } from './storableDateFormats'

describe('isStorableDateTime', () => {
  it.each([
    '2026-12-29T18:00:00.000Z',
    '2026-12-29T18:00:00Z',
    '2026-12-29t18:00:00z',
    '2026-12-29 18:00:00+01:00',
    '2024-02-29T00:00:00Z',
    '1000-01-01T00:00:00Z',
    '9999-12-31T23:59:59.999Z',
  ])('should take %s', (value) => {
    expect(isStorableDateTime(value)).toBe(true)
  })

  it.each([
    ['a leap second', '2026-12-31T23:59:60Z'],
    ['a year before 1000', '0999-12-31T23:59:59Z'],
    ['a year before 1000 in UTC', '1000-01-01T00:30:00+01:00'],
    ['a year after 9999 in UTC', '9999-12-31T23:30:00-01:00'],
    ['an offset without minutes', '2026-12-29T18:00:00+01'],
    ['no offset', '2026-12-29T18:00:00'],
    ['a day the month lacks', '2026-02-29T18:00:00Z'],
    ['a month 0', '2026-00-10T18:00:00Z'],
    ['an hour 24', '2026-12-29T24:00:00Z'],
    ['an offset of 24 hours', '2026-12-29T18:00:00+24:00'],
    ['words', 'friday evening'],
  ])('should refuse %s', (_, value) => {
    expect(isStorableDateTime(value)).toBe(false)
  })
})

describe('isStorableDate', () => {
  it('should take a day', () => {
    expect(isStorableDate('2026-12-29')).toBe(true)
  })

  it.each(['0999-12-31', '2026-02-30', '2026-13-01', '29.12.2026'])(
    'should refuse %s',
    (value) => {
      expect(isStorableDate(value)).toBe(false)
    },
  )
})

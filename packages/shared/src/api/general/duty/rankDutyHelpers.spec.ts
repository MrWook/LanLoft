import { Value } from 'typebox/value'
import { describe, expect, it } from 'vitest'
import {
  type AllDutyAvailability,
  ownDutyAvailabilityTypebox,
} from './dutyAvailability.schema'
import { rankDutyHelpers } from './rankDutyHelpers'

const at = (iso: string): Date => new Date(iso)
const range = (
  start: string,
  end: string,
): AllDutyAvailability[number]['ranges'][number] => ({
  start,
  end,
  note: null,
})
const entry = (
  userId: number,
  ranges: AllDutyAvailability[number]['ranges'],
  preferences = '',
): AllDutyAvailability[number] => ({
  userId,
  displayName: `u${userId}`,
  ranges,
  preferences,
})

const shift = {
  id: null,
  start: at('2026-12-26T10:00:00Z'),
  end: at('2026-12-26T12:00:00Z'),
}

describe('rankDutyHelpers', () => {
  it('sorts full before partial before none', () => {
    const availability = [
      entry(1, []),
      entry(
        2,
        [range('2026-12-26T11:00:00Z', '2026-12-26T13:00:00Z')],
        'no night',
      ),
      entry(3, [range('2026-12-26T09:00:00Z', '2026-12-26T13:00:00Z')]),
      entry(5, [range('2026-12-26T09:00:00Z', '2026-12-26T13:00:00Z')]),
    ]
    const ranked = rankDutyHelpers(
      shift,
      [
        { userId: 1 },
        { userId: 2 },
        { userId: 3 },
        { userId: 4 },
        { userId: 5 },
      ],
      availability,
      [],
    )
    expect(ranked.map((helper) => [helper.userId, helper.cover])).toEqual([
      [3, 'full'],
      [5, 'full'],
      [2, 'partial'],
      [1, 'none'],
      [4, 'none'],
    ])
    expect(ranked.find((helper) => helper.userId === 2)?.preferences).toBe(
      'no night',
    )
    expect(ranked.find((helper) => helper.userId === 4)?.preferences).toBe('')
  })

  it('marks full cover by two abutting ranges', () => {
    const availability = [
      entry(1, [
        range('2026-12-26T10:00:00Z', '2026-12-26T11:00:00Z'),
        range('2026-12-26T11:00:00Z', '2026-12-26T12:00:00Z'),
      ]),
    ]
    expect(
      rankDutyHelpers(shift, [{ userId: 1 }], availability, []).at(0)?.cover,
    ).toBe('full')
  })

  it('marks a helper full across midnight', () => {
    const night = {
      id: null,
      start: at('2026-12-26T22:00:00Z'),
      end: at('2026-12-27T02:00:00Z'),
    }
    const availability = [
      entry(1, [
        range('2026-12-26T20:00:00Z', '2026-12-27T00:00:00Z'),
        range('2026-12-27T00:00:00Z', '2026-12-27T03:00:00Z'),
      ]),
      entry(2, [range('2026-12-26T20:00:00Z', '2026-12-27T00:00:00Z')]),
    ]
    const ranked = rankDutyHelpers(
      night,
      [{ userId: 2 }, { userId: 1 }],
      availability,
      [],
    )
    expect(ranked.map((helper) => [helper.userId, helper.cover])).toEqual([
      [1, 'full'],
      [2, 'partial'],
    ])
  })

  it('marks partial', () => {
    const availability = [
      entry(1, [range('2026-12-26T11:00:00Z', '2026-12-26T14:00:00Z')]),
    ]
    expect(
      rankDutyHelpers(shift, [{ userId: 1 }], availability, []).at(0)?.cover,
    ).toBe('partial')
  })

  it('does not count a range that only touches the shift', () => {
    const availability = [
      entry(1, [range('2026-12-26T12:00:00Z', '2026-12-26T14:00:00Z')]),
    ]
    expect(
      rankDutyHelpers(shift, [{ userId: 1 }], availability, []).at(0)?.cover,
    ).toBe('none')
  })

  it('flags a helper holding an overlapping shift', () => {
    const held = [
      {
        id: 7,
        userId: 1,
        start: at('2026-12-26T11:00:00Z'),
        end: at('2026-12-26T13:00:00Z'),
      },
      {
        id: 8,
        userId: 2,
        start: at('2026-12-26T12:00:00Z'),
        end: at('2026-12-26T13:00:00Z'),
      },
      {
        id: 9,
        userId: 3,
        start: at('2026-12-26T08:00:00Z'),
        end: at('2026-12-26T10:00:00Z'),
      },
    ]
    const ranked = rankDutyHelpers(
      shift,
      [{ userId: 1 }, { userId: 2 }, { userId: 3 }],
      [],
      held,
    )
    expect(ranked.map((helper) => helper.overlapShift)).toEqual([
      true,
      false,
      false,
    ])
  })

  it('ignores the edited shift for the overlap warning', () => {
    const held = [
      {
        id: 7,
        userId: 1,
        start: at('2026-12-26T10:00:00Z'),
        end: at('2026-12-26T12:00:00Z'),
      },
    ]
    const edited = { ...shift, id: 7 }
    expect(
      rankDutyHelpers(edited, [{ userId: 1 }], [], held).at(0)?.overlapShift,
    ).toBe(false)
  })
})

describe('ownDutyAvailabilityTypebox', () => {
  const oneRange = {
    start: '2026-12-26T10:00:00Z',
    end: '2026-12-26T12:00:00Z',
    note: null,
  }
  it('accepts 50 ranges', () => {
    const ranges = Array.from({ length: 50 }, () => oneRange)
    expect(
      Value.Check(ownDutyAvailabilityTypebox, { ranges, preferences: '' }),
    ).toBe(true)
  })
  it('refuses 51 ranges', () => {
    const ranges = Array.from({ length: 51 }, () => oneRange)
    expect(
      Value.Check(ownDutyAvailabilityTypebox, { ranges, preferences: '' }),
    ).toBe(false)
  })
})

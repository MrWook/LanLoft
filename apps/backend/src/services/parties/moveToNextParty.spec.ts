import { describe, expect, it } from 'vitest'
import { moveToNextParty, partyMove } from './moveToNextParty'

describe('moveToNextParty', () => {
  it('moves by the days between the starts', () => {
    const move = partyMove('2026-05-01', '2026-05-15', 'Europe/Berlin')

    expect(
      moveToNextParty(new Date('2026-05-02T16:00:00Z'), move),
    ).toStrictEqual(new Date('2026-05-16T16:00:00Z'))
  })

  it('keeps the wall-clock time across a daylight saving change', () => {
    const move = partyMove('2026-10-16', '2026-10-30', 'Europe/Berlin')

    // 18:00 CEST on the old day, 18:00 CET on the new one
    expect(
      moveToNextParty(new Date('2026-10-17T16:00:00Z'), move),
    ).toStrictEqual(new Date('2026-10-31T17:00:00Z'))
  })

  it('moves backwards for an earlier next party', () => {
    const move = partyMove('2026-05-15', '2026-05-01', 'Europe/Berlin')

    expect(
      moveToNextParty(new Date('2026-05-16T16:00:00Z'), move),
    ).toStrictEqual(new Date('2026-05-02T16:00:00Z'))
  })
})

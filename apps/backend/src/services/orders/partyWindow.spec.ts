import { describe, expect, it } from 'vitest'
import partyWindow from './partyWindow'

describe('partyWindow', () => {
  it('runs from the start day to the day after the end day in the time zone', () => {
    const window = partyWindow('2026-11-27', '2026-11-29', 'Europe/Berlin')

    expect(window?.start.toISOString()).toBe('2026-11-26T23:00:00.000Z')
    expect(window?.end.toISOString()).toBe('2026-11-29T23:00:00.000Z')
  })

  it('reads only the date part of an older save', () => {
    const window = partyWindow(
      '2026-11-27T00:00:00.000Z',
      '2026-11-29T00:00:00.000Z',
      'Europe/Berlin',
    )

    expect(window?.start.toISOString()).toBe('2026-11-26T23:00:00.000Z')
  })

  it('is null for an unreadable or missing date', () => {
    expect(partyWindow('x', '2026-11-29', 'Europe/Berlin')).toBeNull()
    expect(partyWindow('2026-11-27', 'x', 'Europe/Berlin')).toBeNull()
    expect(partyWindow(undefined, '2026-11-29', 'Europe/Berlin')).toBeNull()
    expect(partyWindow('2026-11-27', undefined, 'Europe/Berlin')).toBeNull()
  })

  it('is null when the end lies before the start', () => {
    expect(partyWindow('2026-11-29', '2026-11-27', 'Europe/Berlin')).toBeNull()
  })
})

import { describe, expect, it } from 'vitest'
import formatPartyDate from './formatPartyDate'

describe('formatPartyDate', () => {
  it('should show the calendar day of a midnight UTC date', () => {
    expect(formatPartyDate('2025-11-21T00:00:00.000Z', 'en')).toBe(
      'Nov 21, 2025',
    )
    expect(formatPartyDate('2025-11-21T00:00:00.000Z', 'de')).toBe('21.11.2025')
  })
})

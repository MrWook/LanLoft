import { describe, expect, it } from 'vitest'
import { ruleMinDate, ruleRequire } from './formRules'

describe('formRules', () => {
  describe('ruleRequire', () => {
    it.each(['text', 1, 0, true, ['entry']])('should accept %j', (value) => {
      expect(ruleRequire(value)).toBe(true)
    })

    it.each(['', null, undefined])('should reject %j', (value) => {
      expect(ruleRequire(value)).toBe('is required.')
    })
  })

  describe('ruleMinDate', () => {
    // local time, like the value of a datetime-local input
    const rule = ruleMinDate(new Date(2026, 9, 14, 12, 0))

    it.each(['2026-10-14T12:00', '2026-10-14T12:01', '2027-01-01T00:00'])(
      'should accept %s',
      (value) => {
        expect(rule(value)).toBe(true)
      },
    )

    it.each(['2026-10-14T11:59', 'not a date'])('should reject %s', (value) => {
      expect(rule(value)).toBe('needs to be later than 2026-10-14, 12:00.')
    })
  })
})

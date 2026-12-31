import { describe, expect, it } from 'vitest'
import useFormRules from './useFormRules'

describe('useFormRules', () => {
  describe('ruleRequire', () => {
    it.each(['text', 1, 0, true, ['entry']])('should accept %j', (value) => {
      expect(useFormRules().ruleRequire(value)).toBe(true)
    })

    it.each(['', null, undefined])('should reject %j', (value) => {
      expect(useFormRules().ruleRequire(value)).toBe('form.validation.required')
    })
  })

  describe('ruleFilled', () => {
    it('should accept a text', () => {
      expect(useFormRules().ruleFilled(' text ')).toBe(true)
    })

    it.each(['', '  ', '\n'])('should reject %j', (value) => {
      expect(useFormRules().ruleFilled(value)).toBe('form.validation.required')
    })
  })

  describe('ruleUsername', () => {
    it.each(['Max', ' Max ', 'Ｍａｘ', 'Zoë'])('should accept %j', (value) => {
      expect(useFormRules().ruleUsername(value)).toBe(true)
    })

    it.each(['Ma​x', '‎Max', 'Ma\nx', 'Ma x', 'Ma\tx', '  '])(
      'should reject %j',
      (value) => {
        expect(useFormRules().ruleUsername(value)).toBe(
          'form.validation.username',
        )
      },
    )

    it('should leave an empty value to ruleFilled', () => {
      expect(useFormRules().ruleUsername('')).toBe(true)
    })
  })

  describe('ruleMinLength', () => {
    it.each(['12345678', '123456789'])('should accept %s', (value) => {
      expect(useFormRules().ruleMinLength(8)(value)).toBe(true)
    })

    it('should reject a shorter value with the minimum length', () => {
      expect(useFormRules().ruleMinLength(8)('1234567')).toBe(
        'form.validation.minLength',
      )
      expect(useI18n().t).toHaveBeenCalledWith('form.validation.minLength', {
        minLength: 8,
      })
    })

    it('should leave an empty value to ruleRequire', () => {
      expect(useFormRules().ruleMinLength(8)('')).toBe(true)
    })
  })

  describe('ruleMaxLength', () => {
    it.each(['', '1234', '12345'])('should accept %j', (value) => {
      expect(useFormRules().ruleMaxLength(5)(value)).toBe(true)
    })

    it('should reject a longer value with the maximum length', () => {
      expect(useFormRules().ruleMaxLength(5)('123456')).toBe(
        'form.validation.maxLength',
      )
      expect(useI18n().t).toHaveBeenCalledWith('form.validation.maxLength', {
        maxLength: 5,
      })
    })
  })

  describe('ruleMinDate', () => {
    // 12:00 in the party's zone, Europe/Berlin (UTC+2 in October), which the datetime-local value names whatever zone
    // the machine running the spec is set to (try `TZ=America/New_York`)
    const minDate = new Date('2026-10-14T10:00:00.000Z')

    it.each(['2026-10-14T12:00', '2026-10-14T12:01', '2027-01-01T00:00'])(
      'should accept %s',
      (value) => {
        expect(useFormRules().ruleMinDate(minDate)(value)).toBe(true)
      },
    )

    it.each(['2026-10-14T11:59', 'not a date'])(
      'should reject %s with the date in the format of the language',
      (value) => {
        expect(useFormRules().ruleMinDate(minDate)(value)).toBe(
          'form.validation.minDate',
        )
        expect(useI18n().d).toHaveBeenCalledWith(minDate, 'dateDayTime')
        expect(useI18n().t).toHaveBeenCalledWith('form.validation.minDate', {
          date: `dateDayTime ${minDate.toISOString()}`,
        })
      },
    )
  })
})

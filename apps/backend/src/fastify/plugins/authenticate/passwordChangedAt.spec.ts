import { describe, expect, it } from 'vitest'
import { passwordChangedNow, toTokenTime } from './passwordChangedAt'

describe('passwordChangedAt', () => {
  it('should take the time of now without milliseconds', () => {
    const before = Date.now()

    const changedAt = passwordChangedNow()

    expect(changedAt.getMilliseconds()).toBe(0)
    expect(before - changedAt.getTime()).toBeLessThan(1000)
  })

  it('should put the time into the token in seconds', () => {
    expect(toTokenTime(new Date('2026-11-03T12:00:00.000Z'))).toBe(
      1_793_707_200,
    )
  })

  // a column with fractions would still give the second of the token
  it('should drop the fractions of a second', () => {
    expect(toTokenTime(new Date('2026-11-03T12:00:00.999Z'))).toBe(
      1_793_707_200,
    )
  })

  it('should keep null for a password never changed', () => {
    expect(toTokenTime(null)).toBeNull()
  })
})

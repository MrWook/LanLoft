import { afterEach, describe, expect, it, vi } from 'vitest'
import { passwordChangedNow, toTokenTime } from './passwordChangedAt'

describe('passwordChangedAt', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('should take the time of now without milliseconds', () => {
    const before = Date.now()

    const changedAt = passwordChangedNow(null)

    expect(changedAt.getMilliseconds()).toBe(0)
    expect(before - changedAt.getTime()).toBeLessThan(1000)
  })

  it('should take the next second after a change in the same second', () => {
    vi.useFakeTimers({ now: new Date('2026-11-03T12:00:00.700Z') })

    const changedAt = passwordChangedNow(new Date('2026-11-03T12:00:00.000Z'))

    expect(changedAt).toEqual(new Date('2026-11-03T12:00:01.000Z'))
  })

  // a second change within the same second already took the next one
  it('should stay after a change that took a second ahead', () => {
    vi.useFakeTimers({ now: new Date('2026-11-03T12:00:00.900Z') })

    const changedAt = passwordChangedNow(new Date('2026-11-03T12:00:01.000Z'))

    expect(changedAt).toEqual(new Date('2026-11-03T12:00:02.000Z'))
  })

  it('should take now after a change of an earlier second', () => {
    vi.useFakeTimers({ now: new Date('2026-11-03T12:00:05.300Z') })

    const changedAt = passwordChangedNow(new Date('2026-11-03T12:00:00.000Z'))

    expect(changedAt).toEqual(new Date('2026-11-03T12:00:05.000Z'))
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

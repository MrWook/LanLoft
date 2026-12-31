import { describe, expect, it } from 'vitest'
import FailedLogins from './FailedLogins'

const setup = () => {
  const clock = { now: 0 }
  const failedLogins = new FailedLogins(3, 1000, () => clock.now)
  return { clock, failedLogins }
}

describe('FailedLogins', () => {
  it('should lock a key once it reached the failures', () => {
    const { failedLogins } = setup()

    failedLogins.addFailure('ip user')
    failedLogins.addFailure('ip user')
    expect(failedLogins.isLocked('ip user')).toBe(false)
    failedLogins.addFailure('ip user')

    expect(failedLogins.isLocked('ip user')).toBe(true)
    expect(failedLogins.isLocked('ip other')).toBe(false)
  })

  it('should unlock the key once the window of its first failure passed', () => {
    const { clock, failedLogins } = setup()
    for (let attempt = 0; attempt < 3; attempt += 1) {
      failedLogins.addFailure('ip user')
    }

    clock.now = 999
    expect(failedLogins.isLocked('ip user')).toBe(true)
    clock.now = 1000
    expect(failedLogins.isLocked('ip user')).toBe(false)

    // a new window starts with the next failure
    failedLogins.addFailure('ip user')
    expect(failedLogins.isLocked('ip user')).toBe(false)
  })

  it('should forget the failures of a key on reset', () => {
    const { failedLogins } = setup()
    for (let attempt = 0; attempt < 3; attempt += 1) {
      failedLogins.addFailure('ip user')
    }

    failedLogins.reset('ip user')

    expect(failedLogins.isLocked('ip user')).toBe(false)
  })

  it('should forget the failures of a key whose window began before the given time', () => {
    const { clock, failedLogins } = setup()
    clock.now = 100
    for (let attempt = 0; attempt < 3; attempt += 1) {
      failedLogins.addFailure('ip user')
    }

    failedLogins.resetIfStartedBefore('ip user', 100)
    expect(failedLogins.isLocked('ip user')).toBe(true)
    failedLogins.resetIfStartedBefore('ip user', 101)
    expect(failedLogins.isLocked('ip user')).toBe(false)
  })
})

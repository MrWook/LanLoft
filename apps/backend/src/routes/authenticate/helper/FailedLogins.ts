interface Attempts {
  count: number
  startedAt: number
  resetAt: number
}

// Counts the failed logins of a key (the IP and the user) within a time window, so passwords can't be tried as
// fast as bcrypt allows. Only failures count, so an attendee who logs in on several devices is never locked out.
// Kept in memory: a restart of the backend forgets them, which is fine for the few days of a LAN party
class FailedLogins {
  private attempts = new Map<string, Attempts>()

  constructor(
    private maxFailures: number,
    private windowMs: number,
    private now: () => number = Date.now,
  ) {}

  isLocked(key: string): boolean {
    const attempts = this.attempts.get(key)
    return Boolean(
      attempts &&
      attempts.resetAt > this.now() &&
      attempts.count >= this.maxFailures,
    )
  }

  addFailure(key: string): void {
    const now = this.now()
    this.removeExpired(now)
    const attempts = this.attempts.get(key)
    if (attempts) {
      attempts.count += 1
    } else {
      this.attempts.set(key, {
        count: 1,
        startedAt: now,
        resetAt: now + this.windowMs,
      })
    }
  }

  reset(key: string): void {
    this.attempts.delete(key)
  }

  // Forgets the failures of a key whose window began before the given time, such as the last change of the password:
  // the guesses made before it are of no use any more, and a password the help desk just reset must not be refused.
  resetIfStartedBefore(key: string, time: number): void {
    const attempts = this.attempts.get(key)
    if (attempts && attempts.startedAt < time) {
      this.attempts.delete(key)
    }
  }

  private removeExpired(now: number) {
    for (const [key, attempts] of this.attempts) {
      if (attempts.resetAt <= now) {
        this.attempts.delete(key)
      }
    }
  }
}

export default FailedLogins

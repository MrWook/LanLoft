// Remembers until when a key may not act again. Kept in memory like FailedLogins: a restart forgets the cooldowns,
// which at worst allows one more try.
class Cooldowns {
  private endsAt = new Map<string, number>()

  constructor(
    private durationMs: number,
    private now: () => number = Date.now,
  ) {}

  // Starts the cooldown of the key and answers true, or answers false while one is still running.
  tryStart(key: string): boolean {
    const now = this.now()
    this.removeExpired(now)
    if (this.endsAt.has(key)) {
      return false
    }
    this.endsAt.set(key, now + this.durationMs)
    return true
  }

  private removeExpired(now: number) {
    for (const [key, endsAt] of this.endsAt) {
      if (endsAt <= now) {
        this.endsAt.delete(key)
      }
    }
  }
}

export default Cooldowns

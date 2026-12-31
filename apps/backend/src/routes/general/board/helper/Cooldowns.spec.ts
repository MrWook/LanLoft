import { describe, expect, it } from 'vitest'
import Cooldowns from './Cooldowns'

describe('Cooldowns', () => {
  it('should refuse a key while its cooldown runs and take it again afterwards', () => {
    let now = 0
    const cooldowns = new Cooldowns(1000, () => now)

    expect(cooldowns.tryStart('a')).toBe(true)
    expect(cooldowns.tryStart('a')).toBe(false)
    expect(cooldowns.tryStart('b')).toBe(true)

    now = 999
    expect(cooldowns.tryStart('a')).toBe(false)
    now = 1000
    expect(cooldowns.tryStart('a')).toBe(true)
  })
})

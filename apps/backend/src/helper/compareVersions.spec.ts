import { describe, expect, it } from 'vitest'
import compareVersions from './compareVersions'

describe('compareVersions', () => {
  it('orders versions by their numbers, not as text', () => {
    expect(compareVersions('1.4.0', '1.5.0')).toBeLessThan(0)
    expect(compareVersions('1.10.0', '1.9.3')).toBeGreaterThan(0)
    expect(compareVersions('2.0.0', '2.0.0')).toBe(0)
  })

  it('ignores a leading v and a pre-release suffix', () => {
    expect(compareVersions('v1.2.0', '1.2.0')).toBe(0)
    expect(compareVersions('1.2.0-rc.1', '1.2.0')).toBe(0)
  })

  it('returns null when a side is not x.y.z', () => {
    expect(compareVersions('dev', '1.0.0')).toBeNull()
    expect(compareVersions('1.0.0', 'dev')).toBeNull()
    expect(compareVersions('1.0', '1.0.0')).toBeNull()
  })
})

import { describe, expect, it } from 'vitest'
import parseLanServerTime from './parseLanServerTime'

describe('parseLanServerTime', () => {
  it('should parse the players format as UTC', () => {
    expect(parseLanServerTime('2026-11-26 08:26:01')).toEqual(
      new Date('2026-11-26T08:26:01Z'),
    )
  })

  it("should parse Go's time.String output and cut the fraction to ms", () => {
    expect(
      parseLanServerTime(
        '2026-11-26 08:26:21.634937882 +0000 UTC m=+51.880956608',
      ),
    ).toEqual(new Date('2026-11-26T08:26:21.634Z'))
  })

  it('should apply the offset', () => {
    expect(parseLanServerTime('2026-11-26 10:26:21.5 +0200 CEST')).toEqual(
      new Date('2026-11-26T08:26:21.500Z'),
    )
  })

  it('should return null for null and empty values', () => {
    expect(parseLanServerTime(null)).toBeNull()
    expect(parseLanServerTime(undefined)).toBeNull()
    expect(parseLanServerTime('')).toBeNull()
  })

  it('should return invalid for anything else', () => {
    expect(parseLanServerTime('yesterday')).toBe('invalid')
    expect(parseLanServerTime('2026-13-45 99:99:99')).toBe('invalid')
  })
})

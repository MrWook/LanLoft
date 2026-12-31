import { describe, expect, it } from 'vitest'
import formatTimeLeft from './formatTimeLeft'

const until = '2026-11-24T19:00:00.000Z'

describe('formatTimeLeft', () => {
  it.each([
    ['2026-11-24T17:55:00.000Z', '1:05'],
    ['2026-11-24T18:59:30.000Z', '0:01'],
    ['2026-11-22T19:00:00.000Z', '48:00'],
    ['2026-11-24T19:00:00.000Z', '0:00'],
    ['2026-11-24T19:30:00.000Z', '0:00'],
  ])('should give the time left at %s as %s', (now, expected) => {
    expect(formatTimeLeft(until, new Date(now))).toBe(expected)
  })
})

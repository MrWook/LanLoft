import { describe, expect, it } from 'vitest'
import formatTimeLeft from './formatTimeLeft'

const until = '2026-11-24T19:00:00.000Z'
const t = (key: string, named: Readonly<Record<string, number>>) =>
  `${key} ${JSON.stringify(named)}`

describe('formatTimeLeft', () => {
  it.each([
    [
      '2026-11-24T17:55:00.000Z',
      'timeLeft.hoursMinutes {"hours":1,"minutes":5}',
    ],
    [
      '2026-11-24T16:30:00.000Z',
      'timeLeft.hoursMinutes {"hours":2,"minutes":30}',
    ],
    ['2026-11-24T17:00:00.000Z', 'timeLeft.hours {"hours":2}'],
    ['2026-11-24T18:00:00.000Z', 'timeLeft.hours {"hours":1}'],
    ['2026-11-24T18:00:30.000Z', 'timeLeft.hours {"hours":1}'],
    ['2026-11-24T18:35:00.000Z', 'timeLeft.minutes {"minutes":25}'],
    ['2026-11-24T18:59:30.000Z', 'timeLeft.minutes {"minutes":1}'],
    [
      '2026-11-23T19:01:00.000Z',
      'timeLeft.hoursMinutes {"hours":23,"minutes":59}',
    ],
    ['2026-11-24T19:00:00.000Z', 'timeLeft.minutes {"minutes":0}'],
    ['2026-11-24T19:30:00.000Z', 'timeLeft.minutes {"minutes":0}'],
  ])('should give the time left at %s as %s', (now, expected) => {
    expect(formatTimeLeft(until, new Date(now), t)).toBe(expected)
  })

  it.each([
    ['a day', '2026-11-23T19:00:00.000Z'],
    ['three days', '2026-11-21T18:45:00.000Z'],
    ['decades', '2000-01-01T00:00:00.000Z'],
  ])('should give nothing with %s left', (_label, now) => {
    expect(formatTimeLeft(until, new Date(now), t)).toBeNull()
  })
})

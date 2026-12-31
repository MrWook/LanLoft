import { describe, expect, it } from 'vitest'
import { nextStart, upcoming } from './rollingWindow'

const at = (minutes: number) => new Date(Date.UTC(2026, 10, 27, 12, minutes))
const now = at(0)

describe('rollingWindow', () => {
  it('upcoming keeps the running and the soon starting rows', () => {
    const rows = [
      { start: at(-60), end: at(-1) },
      { start: at(-10), end: at(20) },
      { start: at(100), end: at(150) },
      { start: at(130), end: at(160) },
    ]
    expect(upcoming(rows, now, 2 * 3_600_000)).toEqual([rows[1], rows[2]])
  })

  it('nextStart follows the last running or coming row', () => {
    expect(
      nextStart(
        [
          { start: at(-10), end: at(20) },
          { start: at(20), end: at(80) },
        ],
        now,
      ),
    ).toEqual(at(80))
    expect(nextStart([{ start: at(-60), end: at(-1) }], now)).toEqual(now)
  })
})

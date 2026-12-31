import { describe, expect, it } from 'vitest'
import { createStart, nextStart, shiftable, upcoming } from './rollingWindow'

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

  it('keeps the timetable within the horizon over many hours', () => {
    const MINUTE = 60_000
    const horizonMs = 120 * MINUTE
    let seed = 7
    const random = () => {
      seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648
      return seed / 2_147_483_648
    }
    let rows: { id: number; start: Date; end: Date }[] = []
    let nextId = 1
    let maxLive = 0
    let maxCount = 0
    let gapChecks = 0
    // The action runs about every 87 s; the clock is fake.
    for (let tick = 0; tick < (12 * 3600) / 87; tick++) {
      const clock = new Date(at(0).getTime() + tick * 87_000)
      const start = createStart(rows, clock, horizonMs, 3)
      const shifted = shiftable(rows, clock, horizonMs, 15 * MINUTE)
      const old = rows.find((row) => row.end <= clock)
      const moves = [
        shifted &&
          (() => {
            rows = rows.map((row) =>
              row === shifted
                ? {
                    ...row,
                    start: new Date(row.start.getTime() + 15 * MINUTE),
                    end: new Date(row.end.getTime() + 15 * MINUTE),
                  }
                : row,
            )
          }),
        old &&
          (() => {
            rows = rows.filter((row) => row !== old)
          }),
      ].filter((move) => move !== undefined)
      if (start) {
        rows.push({
          id: nextId++,
          start,
          end: new Date(start.getTime() + (30 + random() * 60) * MINUTE),
        })
      } else if (moves.length) {
        moves[Math.floor(random() * moves.length)]()
      }

      const live = rows.filter((row) => row.end > clock)
      maxLive = Math.max(maxLive, live.length)
      maxCount = Math.max(maxCount, rows.length)
      expect(
        rows.every((row) => row.start.getTime() < clock.getTime() + horizonMs),
      ).toBe(true)
      if (tick > 10) {
        gapChecks++
        const soon = live.some(
          (row) => row.start.getTime() <= clock.getTime() + 15 * MINUTE,
        )
        expect(soon).toBe(true)
      }
    }
    expect(gapChecks).toBeGreaterThan(400)
    expect(maxLive).toBeLessThanOrEqual(4)
    expect(maxCount).toBeLessThanOrEqual(12)
  })

  it('seeds an empty timetable at now and stops creating beyond the horizon', () => {
    expect(createStart([], now, 120 * 60_000, 3)).toEqual(now)
    const rows = [{ start: at(100), end: at(200) }]
    expect(createStart(rows, now, 120 * 60_000, 3)).toBeUndefined()
  })
})

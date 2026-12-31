import type { AllDutyAvailability } from './dutyAvailability.schema'

export type DutyCover = 'full' | 'partial' | 'none'

export interface RankedDutyHelper {
  userId: number
  cover: DutyCover
  overlapShift: boolean
  preferences: string
}

interface Interval {
  start: number
  end: number
}

const coverOrder: Record<DutyCover, number> = { full: 0, partial: 1, none: 2 }

// Sorting by start lets abutting and overlapping ranges fold into one
const mergeIntervals = (intervals: readonly Interval[]): Interval[] => {
  const merged: Interval[] = []
  for (const interval of [...intervals].sort((a, b) => a.start - b.start)) {
    const last = merged.at(-1)
    if (last !== undefined && interval.start <= last.end) {
      last.end = Math.max(last.end, interval.end)
    } else {
      merged.push({ ...interval })
    }
  }
  return merged
}

const coverOf = (
  shift: Interval,
  ranges: AllDutyAvailability[number]['ranges'],
): DutyCover => {
  const merged = mergeIntervals(
    ranges.map((range) => ({
      start: Date.parse(range.start),
      end: Date.parse(range.end),
    })),
  )
  if (
    merged.some((range) => range.start <= shift.start && range.end >= shift.end)
  ) {
    return 'full'
  }
  if (
    merged.some((range) => range.start < shift.end && shift.start < range.end)
  ) {
    return 'partial'
  }
  return 'none'
}

export const rankDutyHelpers = (
  shift: { id: number | null; start: Date; end: Date },
  helpers: readonly { userId: number }[],
  availability: AllDutyAvailability,
  shifts: readonly {
    id: number
    userId: number | null
    start: Date
    end: Date
  }[],
): RankedDutyHelper[] => {
  const interval = { start: shift.start.getTime(), end: shift.end.getTime() }
  return helpers
    .map(({ userId }): RankedDutyHelper => {
      const entry = availability.find(
        (candidate) => candidate.userId === userId,
      )
      const overlapShift = shifts.some(
        (other) =>
          other.userId === userId &&
          other.id !== shift.id &&
          interval.start < other.end.getTime() &&
          other.start.getTime() < interval.end,
      )
      return {
        userId,
        cover: entry === undefined ? 'none' : coverOf(interval, entry.ranges),
        overlapShift,
        preferences: entry === undefined ? '' : entry.preferences,
      }
    })
    .sort((a, b) => coverOrder[a.cover] - coverOrder[b.cover])
}

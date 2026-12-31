import { getMilliseconds, getMinutes, getSeconds } from 'date-fns'
import { tz } from '@date-fns/tz'
import type { DutyAvailabilityRange } from '@repo/shared/src/api/general/duty/dutyAvailability.schema'

// The step of the page's time pickers, the timetable's one
const STEP_MINUTES = 30

const isOnStep = (date: Date, timeZone: string): boolean => {
  const inTimeZone = tz(timeZone)
  return (
    getMinutes(date, { in: inTimeZone }) % STEP_MINUTES === 0 &&
    getSeconds(date) === 0 &&
    getMilliseconds(date) === 0
  )
}

// Whether the ranges are sorted by their start, each starts and ends on the half hour of the party's zone with the end
// after the start, none overlaps the one before (abutting is fine) and all lie inside the party. Without a party window
// nothing can be checked, so nothing is accepted.
const areRangesValid = (
  ranges: readonly DutyAvailabilityRange[],
  window: { start: Date; end: Date } | null,
  timeZone: string,
): boolean => {
  if (ranges.length === 0) {
    return true
  }
  if (!window) {
    return false
  }
  let previousEnd = window.start.getTime()
  for (const range of ranges) {
    const start = new Date(range.start)
    const end = new Date(range.end)
    const isInside =
      start.getTime() >= previousEnd && end.getTime() <= window.end.getTime()
    if (
      !isInside ||
      end <= start ||
      !isOnStep(start, timeZone) ||
      !isOnStep(end, timeZone)
    ) {
      return false
    }
    previousEnd = end.getTime()
  }
  return true
}

export default areRangesValid

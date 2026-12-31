import { TZDate } from '@date-fns/tz'

export const DUTY_SERIES_MAX_SHIFTS = 100

export interface DutySeriesInput {
  title: string
  note: string | null
  firstStart: Date
  lastStart: Date
  // 15 to 1440 minutes
  durationMinutes: number
  // 15 to 10080 minutes
  intervalMinutes: number
}

export interface DutySeriesShift {
  start: Date
  end: Date
}

// The starts and the ends step in the wall-clock time of the zone, so a series that
// crosses a change of the clocks keeps its times and back to back shifts always abut
// (a shift across the change lasts an hour more or less in real time). Each start is counted from the first
// one, so no rounding or shift of an earlier step carries over. The check of the
// maximum belongs to the route. The list stops one past the maximum, so the route
// can still tell that a series is too long without the builder allocating an
// unbounded list for a far-future last start.
export const buildSeriesShifts = (
  series: Readonly<DutySeriesInput>,
  timeZone: string,
): DutySeriesShift[] => {
  const shifts: DutySeriesShift[] = []
  const lastStart = series.lastStart.getTime()
  for (let step = 0; step <= DUTY_SERIES_MAX_SHIFTS; step++) {
    const zoned = new TZDate(series.firstStart, timeZone)
    zoned.setMinutes(zoned.getMinutes() + step * series.intervalMinutes)
    const start = new Date(zoned.getTime())
    if (start.getTime() > lastStart) {
      return shifts
    }
    const zonedEnd = new TZDate(start, timeZone)
    zonedEnd.setMinutes(zonedEnd.getMinutes() + series.durationMinutes)
    shifts.push({ start, end: new Date(zonedEnd.getTime()) })
  }
  return shifts
}

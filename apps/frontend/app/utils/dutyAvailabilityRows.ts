import { fromWallClock, toWallClock } from '~/utils/wallClock'
import type { DutyAvailabilityRange } from '@repo/shared/src/api/general/duty/dutyAvailability.schema'

// The ranges of the API are instants. The card and the overview show them on the days of the party's zone, as minutes
// since that day's midnight, so a range over midnight is two rows.
export interface AvailabilityRow {
  // 'yyyy-MM-dd' in the party's zone
  day: string
  // minutes since midnight, 0 to 1410
  start: number
  // minutes since midnight, 30 to 1440 (the midnight that ends the day)
  end: number
  note: string
}

export const MINUTES_PER_DAY = 1440
// the step of the API, the half hour
export const AVAILABILITY_STEP = 30

const toMinutes = (time: string) =>
  Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5))

const nextDay = (day: string) => {
  const date = new Date(`${day}T00:00:00.000Z`)
  date.setUTCDate(date.getUTCDate() + 1)
  return date.toISOString().slice(0, 10)
}

export const formatMinutes = (minutes: number) =>
  `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`

export const toRows = (
  ranges: readonly DutyAvailabilityRange[],
  timeZone: string,
): AvailabilityRow[] => {
  const rows: AvailabilityRow[] = []
  for (const range of ranges) {
    const [startDay = '', startTime = ''] = toWallClock(
      new Date(range.start),
      timeZone,
    ).split(' ')
    const [endDay = '', endTime = ''] = toWallClock(
      new Date(range.end),
      timeZone,
    ).split(' ')
    for (let day = startDay; day <= endDay; day = nextDay(day)) {
      const start = day === startDay ? toMinutes(startTime) : 0
      const end = day === endDay ? toMinutes(endTime) : MINUTES_PER_DAY
      // a range that ends at midnight leaves nothing for the day it ends on
      if (end > start) {
        rows.push({ day, start, end, note: range.note ?? '' })
      }
    }
  }
  return rows.sort(
    (a, b) => a.day.localeCompare(b.day) || a.start - b.start || a.end - b.end,
  )
}

const toInstant = (day: string, minutes: number, timeZone: string) =>
  minutes === MINUTES_PER_DAY
    ? fromWallClock(`${nextDay(day)} 00:00`, timeZone)
    : fromWallClock(`${day} ${formatMinutes(minutes)}`, timeZone)

// Abutting rows with the same note are one range, so a range over midnight comes back as the one the helper meant.
export const toRanges = (
  rows: readonly AvailabilityRow[],
  timeZone: string,
): DutyAvailabilityRange[] => {
  const instants = rows
    .map(({ day, start, end, note }) => ({
      start: toInstant(day, start, timeZone).toISOString(),
      end: toInstant(day, end, timeZone).toISOString(),
      note: note.trim() || null,
    }))
    .sort((a, b) => a.start.localeCompare(b.start))
  const merged: DutyAvailabilityRange[] = []
  for (const range of instants) {
    const last = merged.at(-1)
    if (last?.end === range.start && last.note === range.note) {
      last.end = range.end
    } else {
      merged.push(range)
    }
  }
  return merged
}

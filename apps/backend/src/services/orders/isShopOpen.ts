import { addDays } from 'date-fns'
import { TZDate } from '@date-fns/tz'
import {
  parseOpeningHours,
  type OpeningWindow,
} from '@repo/shared/src/api/admin/settings/settingsTypes'

// A window is wall-clock time in the party's zone, so a day with a DST change keeps its hours instead of its length.
const atTime = (day: TZDate, time: string) => {
  const hours = Number(time.slice(0, 2))
  const minutes = Number(time.slice(3, 5))
  return new TZDate(
    day.getFullYear(),
    day.getMonth(),
    day.getDate(),
    hours,
    minutes,
    0,
    0,
    day.timeZone,
  )
}

// The window of one day: a window whose end lies before its start ends on the next day. The end is exclusive.
const bounds = (day: TZDate, window: OpeningWindow) => {
  const start = atTime(day, window.from)
  const until = atTime(day, window.until)
  const end =
    until.getTime() > start.getTime()
      ? until
      : atTime(addDays(day, 1), window.until)
  return { start: start.getTime(), end: end.getTime() }
}

// Closed while the counter's switch is on, or when opening hours are set and the moment lies outside every window.
const isShopOpen = (
  settings: { shopClosed: boolean; shopOpeningHours: string },
  now: Date,
  timeZone: string,
): boolean => {
  if (settings.shopClosed) {
    return false
  }
  const windows = parseOpeningHours(settings.shopOpeningHours)
  if (windows.length === 0) {
    return true
  }
  const today = new TZDate(now, timeZone)
  const yesterday = addDays(today, -1)
  // The window of yesterday may still run into today.
  return windows.some((window) =>
    [yesterday, today].some((day) => {
      const { start, end } = bounds(day, window)
      return start <= now.getTime() && now.getTime() < end
    }),
  )
}

// The earliest start of a window after the moment, null without opening hours.
export const nextWindowStart = (
  openingHours: string,
  now: Date,
  timeZone: string,
): Date | null => {
  const windows = parseOpeningHours(openingHours)
  const today = new TZDate(now, timeZone)
  const starts = windows.flatMap((window) =>
    [today, addDays(today, 1)].map((day) => atTime(day, window.from).getTime()),
  )
  const upcoming = starts.filter((start) => start > now.getTime())
  const first = Math.min(...upcoming)
  return upcoming.length === 0 ? null : new Date(first)
}

export default isShopOpen

import { tz } from '@date-fns/tz'
import { format } from 'date-fns'
import { QuietHoursMode } from '@repo/shared/src/api/notificationAreas'

export interface QuietHours {
  start: string
  end: string
}

// A user in mode default stores no hours, so a change of the orga's default reaches them without touching their rows.
export function resolveQuietHours(
  user: {
    quietHoursMode: QuietHoursMode
    quietHoursStart: string | null
    quietHoursEnd: string | null
  },
  defaults: { start: string | null; end: string | null },
): QuietHours | null {
  if (user.quietHoursMode === QuietHoursMode.OFF) {
    return null
  }
  const start =
    user.quietHoursMode === QuietHoursMode.CUSTOM
      ? user.quietHoursStart
      : defaults.start
  const end =
    user.quietHoursMode === QuietHoursMode.CUSTOM
      ? user.quietHoursEnd
      : defaults.end
  if (!start || !end) {
    return null
  }
  return { start, end }
}

// HH:mm strings of the same length compare like the minutes of the day, so no parsing is needed.
export function isQuietAt(
  now: Date,
  hours: QuietHours | null,
  timeZone: string,
): boolean {
  if (!hours) {
    return false
  }
  const minuteOfDay = format(now, 'HH:mm', { in: tz(timeZone) })
  const { start, end } = hours
  if (start === end) {
    return false
  }
  if (start < end) {
    return minuteOfDay >= start && minuteOfDay < end
  }
  return minuteOfDay >= start || minuteOfDay < end
}

interface QuietPreferences {
  quietHoursMode: QuietHoursMode
  quietHoursStart: string | null
  quietHoursEnd: string | null
}

// A user without a row of preferences follows the defaults, like one in mode default.
export function isQuietForUser(
  now: Date,
  preferences: QuietPreferences | undefined,
  defaults: { start: string | null; end: string | null },
  timeZone: string,
): boolean {
  const user = preferences ?? {
    quietHoursMode: QuietHoursMode.DEFAULT,
    quietHoursStart: null,
    quietHoursEnd: null,
  }
  return isQuietAt(now, resolveQuietHours(user, defaults), timeZone)
}

// Do not disturb is set by hand and ends at its time, whatever the night says
export function isDoNotDisturbAt(
  now: Date,
  user: { doNotDisturbUntil: Date | null } | undefined,
): boolean {
  return (
    user !== undefined &&
    user.doNotDisturbUntil !== null &&
    user.doNotDisturbUntil > now
  )
}

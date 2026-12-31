import type { FastifyServerOptions } from 'fastify'

type AjvCompilerOptions = NonNullable<FastifyServerOptions['ajv']>
type Ajv = Parameters<NonNullable<AjvCompilerOptions['onCreate']>>[0]

// The years a DATETIME column of MariaDB holds; the connection writes in UTC (`timezone: 'Z'`), so the year of the
// instant in UTC counts, not the one typed with its offset
const MIN_YEAR = 1000
const MAX_YEAR = 9999

const DATE = /^(\d{4})-(\d{2})-(\d{2})$/
const TIME = /^(\d{2}):(\d{2}):(\d{2})(?:\.\d+)?(?:z|[+-](\d{2}):(\d{2}))$/i
const DATE_TIME_SEPARATOR = /[Tt ]/
const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31] as const

const isLeapYear = (year: number): boolean =>
  year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0)

const isCalendarDate = (value: string): boolean => {
  const match = DATE.exec(value)
  if (!match) {
    return false
  }
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const daysInMonth = DAYS_IN_MONTH.at(month - 1)
  if (daysInMonth === undefined || month < 1) {
    return false
  }
  return day >= 1 && day <= (month === 2 && isLeapYear(year) ? 29 : daysInMonth)
}

// A second of 60 is no time here: ajv-formats takes it as a leap second, while `new Date` makes it an Invalid Date
const isClockTime = (value: string): boolean => {
  const match = TIME.exec(value)
  if (!match) {
    return false
  }
  // Without an offset (`Z`) the groups of its hours and minutes stay empty
  const offsetHours = Number(match.at(4) ?? 0)
  const offsetMinutes = Number(match.at(5) ?? 0)
  return (
    Number(match[1]) <= 23 &&
    Number(match[2]) <= 59 &&
    Number(match[3]) <= 59 &&
    offsetHours <= 23 &&
    offsetMinutes <= 59
  )
}

const isStorableInstant = (value: string): boolean => {
  const time = Date.parse(value)
  if (Number.isNaN(time)) {
    return false
  }
  const year = new Date(time).getUTCFullYear()
  return year >= MIN_YEAR && year <= MAX_YEAR
}

// An RFC 3339 date-time with its offset, which `new Date` reads to the same instant and MariaDB stores
export const isStorableDateTime = (value: string): boolean => {
  const parts = value.split(DATE_TIME_SEPARATOR)
  const date = parts.at(0)
  const time = parts.at(1)
  return (
    parts.length === 2 &&
    date !== undefined &&
    time !== undefined &&
    isCalendarDate(date) &&
    isClockTime(time) &&
    isStorableInstant(value)
  )
}

// A day (yyyy-MM-dd) whose midnight UTC MariaDB stores
export const isStorableDate = (value: string): boolean =>
  isCalendarDate(value) && isStorableInstant(value)

// Replaces the `date-time` and `date` formats of ajv-formats for every request schema. Those accept what the routes
// can't use: a leap second and an offset without minutes, which `new Date` turns into an Invalid Date, and a year
// outside 1000-9999, which MariaDB refuses; either ended in a 500 instead of the validation error. Runs in `onCreate`,
// as Fastify adds ajv-formats after its plugins and would overwrite them.
export const addStorableDateFormats = (ajv: Ajv): void => {
  ajv.addFormat('date-time', { type: 'string', validate: isStorableDateTime })
  ajv.addFormat('date', { type: 'string', validate: isStorableDate })
}

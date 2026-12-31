const LAN_SERVER_TIME =
  /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2}):(\d{2})(?:\.(\d+))?(?: ([+-])(\d{2})(\d{2}))?(?:\s.*)?$/

// Null means the value is empty, 'invalid' means it is set but unreadable.
export default function parseLanServerTime(
  value: string | null | undefined,
): Date | null | 'invalid' {
  if (value === null || value === undefined || value.trim() === '') {
    return null
  }
  const match = LAN_SERVER_TIME.exec(value.trim())
  if (!match) {
    return 'invalid'
  }
  const [, year, month, day, hour, minute, second, , , oh, om] = match
  // the optional groups are undefined when they didn't match, which the type of an index leaves out
  const fraction = match.at(7)
  const sign = match.at(8)
  const milliseconds = Number((fraction ?? '').padEnd(3, '0').slice(0, 3))
  const offsetMinutes =
    sign === undefined
      ? 0
      : (sign === '-' ? -1 : 1) * (Number(oh) * 60 + Number(om))
  const utc = Date.UTC(
    Number(year),
    Number(month) - 1,
    Number(day),
    Number(hour),
    Number(minute),
    Number(second),
    milliseconds,
  )
  const date = new Date(utc - offsetMinutes * 60_000)
  // Date.UTC rolls over impossible dates such as month 13, so compare back.
  const isRolledOver =
    Number.isNaN(date.getTime()) ||
    new Date(utc).getUTCMonth() !== Number(month) - 1 ||
    new Date(utc).getUTCDate() !== Number(day) ||
    Number(hour) > 23 ||
    Number(minute) > 59 ||
    Number(second) > 59
  return isRolledOver ? 'invalid' : date
}

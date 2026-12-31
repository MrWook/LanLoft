// The time until a deadline as hours and minutes (1:05), never below 0:00. Rounded up, so the last minute before
// the deadline does not read 0:00.
const formatTimeLeft = (until: string, now: Date): string => {
  const minutes = Math.max(
    0,
    Math.ceil((Date.parse(until) - now.getTime()) / 60000),
  )
  return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}`
}

export default formatTimeLeft

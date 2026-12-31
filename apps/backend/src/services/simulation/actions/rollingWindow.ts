export interface Slot {
  start: Date
  end: Date
}

// The rows that are running or start within the horizon.
export const upcoming = <T extends Slot>(
  rows: T[],
  now: Date,
  horizonMs: number,
): T[] =>
  rows.filter(
    (row) => row.end > now && row.start.getTime() < now.getTime() + horizonMs,
  )

// The end of the last running or coming row, so a new slot follows it without a gap or an overlap.
export const nextStart = (rows: Slot[], now: Date): Date => {
  const ends = rows.filter((row) => row.end > now).map((row) => row.end)
  return ends.length
    ? new Date(Math.max(...ends.map((end) => end.getTime())))
    : now
}

// Where a new row starts, or undefined while enough rows are running or coming or the chain already reaches past the
// horizon. Without that bound every call would append another row behind the chain and the list would grow for good.
export const createStart = (
  rows: Slot[],
  now: Date,
  horizonMs: number,
  wanted: number,
): Date | undefined => {
  if (upcoming(rows, now, horizonMs).length >= wanted) {
    return undefined
  }
  const start = nextStart(rows, now)
  return start.getTime() < now.getTime() + horizonMs ? start : undefined
}

// The row that may move later by the step: only the last one that has not started, since a row in the middle would
// overlap its follower, and only while it stays inside the horizon and leaves at most one step of gap before it.
export const shiftable = <T extends Slot>(
  rows: T[],
  now: Date,
  horizonMs: number,
  stepMs: number,
): T | undefined => {
  const notStarted = rows.filter((row) => row.start > now)
  const last = notStarted.reduce<T | undefined>(
    (latest, row) => (!latest || row.start > latest.start ? row : latest),
    undefined,
  )
  if (!last) {
    return undefined
  }
  const newStart = last.start.getTime() + stepMs
  const previousEnds = rows
    .filter((row) => row !== last && row.end > now)
    .map((row) => row.end.getTime())
  const gapFrom = Math.max(now.getTime(), ...previousEnds)
  const isInside = newStart < now.getTime() + horizonMs
  return isInside && newStart - gapFrom <= stepMs ? last : undefined
}

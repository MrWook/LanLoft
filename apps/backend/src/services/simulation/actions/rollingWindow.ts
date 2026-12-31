export interface Slot {
  start: Date
  end: Date
}

// The rows that are running or start within the horizon
export const upcoming = <T extends Slot>(
  rows: T[],
  now: Date,
  horizonMs: number,
): T[] =>
  rows.filter(
    (row) => row.end > now && row.start.getTime() < now.getTime() + horizonMs,
  )

// The end of the last running or coming row, so a new slot follows it without a gap or an overlap
export const nextStart = (rows: Slot[], now: Date): Date => {
  const ends = rows.filter((row) => row.end > now).map((row) => row.end)
  return ends.length
    ? new Date(Math.max(...ends.map((end) => end.getTime())))
    : now
}

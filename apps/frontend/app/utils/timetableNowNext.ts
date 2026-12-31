import { addMinutes } from 'date-fns'
import type { TimetableEntry } from '@repo/shared/src/api/gaming/timetable/listTimetable.schema'

// A tournament has a start and no end. The timetable draws it this long, and it counts as now for as long, as the
// frontend does not know when its first round is over.
export const TOURNAMENT_DRAWN_MINUTES = 30

// The end a tournament is drawn with, half an hour after its start
export const getTournamentDrawnEnd = (start: Date): Date =>
  addMinutes(start, TOURNAMENT_DRAWN_MINUTES)

// An entry runs from its start to its end. A tournament runs while its check-in is open, even before its start, as
// the players have to check in then, and otherwise for the half hour it is drawn with.
const isRunning = (entry: TimetableEntry, now: Date): boolean => {
  const start = new Date(entry.start)
  switch (entry.kind) {
    case 'entry':
      return start <= now && now <= new Date(entry.end)
    case 'tournament':
      return (
        entry.checkInOpen ||
        (start <= now && now <= getTournamentDrawnEnd(start))
      )
    default: {
      const exhaustive: never = entry
      return exhaustive
    }
  }
}

interface NowNext {
  running: TimetableEntry[]
  next: TimetableEntry | null
}

// What runs now and what starts next, for the big screen and the stream overlay. Several may run side by side, e.g.
// two tournaments; the next one is the first to start that does not run yet.
export const getTimetableNowNext = (
  entries: readonly TimetableEntry[],
  now: Date,
): NowNext => {
  const sorted = [...entries].sort(
    (a, b) => new Date(a.start).getTime() - new Date(b.start).getTime(),
  )
  const running = sorted.filter((entry) => isRunning(entry, now))
  const next =
    sorted.find(
      (entry) => new Date(entry.start) > now && !isRunning(entry, now),
    ) ?? null
  return { running, next }
}

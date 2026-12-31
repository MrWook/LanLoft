import { describe, expect, it } from 'vitest'
import type {
  TimetableEntry,
  TimetableTournamentProgress,
} from '@repo/shared/src/api/gaming/timetable/listTimetable.schema'
import { getTimetableNowNext } from './timetableNowNext'

const now = new Date('2026-10-16T14:00:00.000Z')

const entry = (id: number, start: string, end: string): TimetableEntry => ({
  kind: 'entry',
  id,
  title: `Entry ${String(id)}`,
  details: '',
  start,
  end,
})

const tournament = (
  tournamentId: number,
  start: string,
  checkInOpen: boolean,
  progress: TimetableTournamentProgress = 'notStarted',
): TimetableEntry => ({
  kind: 'tournament',
  tournamentId,
  title: `Tournament ${String(tournamentId)}`,
  start,
  checkInOpen,
  progress,
  gameName: null,
})

describe('getTimetableNowNext', () => {
  it('should run an entry between its start and its end and offer the next one to start', () => {
    const running = entry(
      1,
      '2026-10-16T13:00:00.000Z',
      '2026-10-16T15:00:00.000Z',
    )
    const later = entry(
      2,
      '2026-10-16T18:00:00.000Z',
      '2026-10-16T19:00:00.000Z',
    )
    const sooner = entry(
      3,
      '2026-10-16T16:00:00.000Z',
      '2026-10-16T17:00:00.000Z',
    )
    const past = entry(
      4,
      '2026-10-16T10:00:00.000Z',
      '2026-10-16T11:00:00.000Z',
    )

    expect(getTimetableNowNext([later, past, running, sooner], now)).toEqual({
      running: [running],
      next: sooner,
    })
  })

  it.each([
    [
      'for half an hour from its start',
      '2026-10-16T13:40:00.000Z',
      false,
      true,
    ],
    ['not after half an hour', '2026-10-16T13:29:00.000Z', false, false],
    [
      'while its check-in is open before its start',
      '2026-10-16T15:00:00.000Z',
      true,
      true,
    ],
  ])('should run a tournament %s', (_, start, checkInOpen, isRunning) => {
    const shown = tournament(7, start, checkInOpen)

    expect(getTimetableNowNext([shown], now).running).toEqual(
      isRunning ? [shown] : [],
    )
  })

  it('should not offer a tournament with an open check-in as next', () => {
    const checkIn = tournament(7, '2026-10-16T15:00:00.000Z', true)
    const upcoming = tournament(8, '2026-10-16T16:00:00.000Z', false)

    expect(getTimetableNowNext([checkIn, upcoming], now)).toEqual({
      running: [checkIn],
      next: upcoming,
    })
  })

  it('should run a tournament the organizers started before its start and not offer it as next', () => {
    const early = tournament(7, '2026-10-16T15:00:00.000Z', false, 'running')
    const upcoming = tournament(8, '2026-10-16T16:00:00.000Z', false)

    expect(getTimetableNowNext([early, upcoming], now)).toEqual({
      running: [early],
      next: upcoming,
    })
  })

  it('should neither run nor offer a tournament the organizers finished, whatever its start', () => {
    const doneEarly = tournament(7, '2026-10-16T15:00:00.000Z', false, 'done')
    const doneWithinHalfHour = tournament(
      8,
      '2026-10-16T13:50:00.000Z',
      false,
      'done',
    )

    expect(getTimetableNowNext([doneEarly, doneWithinHalfHour], now)).toEqual({
      running: [],
      next: null,
    })
  })

  it('should keep a running tournament running after its half hour', () => {
    const long = tournament(7, '2026-10-16T10:00:00.000Z', false, 'running')

    expect(getTimetableNowNext([long], now).running).toEqual([long])
  })

  it('should offer nothing without entries', () => {
    expect(getTimetableNowNext([], now)).toEqual({ running: [], next: null })
  })
})

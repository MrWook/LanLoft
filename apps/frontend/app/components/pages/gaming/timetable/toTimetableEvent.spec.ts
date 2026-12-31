import { afterEach, describe, expect, it, vi } from 'vitest'
import toTimetableEvent, {
  getTimetableEntryStatus,
  getTimetableEventStatus,
  withTimetableEventStatus,
} from './toTimetableEvent'
import type { TimetableTournament } from '@repo/shared/src/api/gaming/timetable/listTimetable.schema'

const start = new Date('2026-10-16T13:00:00.000Z')
const end = new Date('2026-10-16T17:00:00.000Z')

describe('getTimetableEventStatus', () => {
  it.each([
    ['2026-10-16T12:00:00.000Z', 'upcoming'],
    ['2026-10-16T13:00:00.000Z', 'upcoming'],
    ['2026-10-16T14:00:00.000Z', 'running'],
    ['2026-10-16T17:00:00.000Z', 'upcoming'],
    ['2026-10-16T18:00:00.000Z', 'past'],
  ])('should call an event at %s %s', (now, status) => {
    expect(getTimetableEventStatus(start, end, new Date(now))).toBe(status)
  })
})

describe('toTimetableEvent', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('should turn an entry into an event with its status as of now', () => {
    vi.useFakeTimers({
      now: new Date('2026-10-16T14:00:00.000Z'),
      toFake: ['Date'],
    })

    const event = toTimetableEvent(
      {
        kind: 'entry',
        id: 3,
        title: 'Tournament',
        details: 'Bring your own mouse',
        start: start.toISOString(),
        end: end.toISOString(),
      },
      { editable: true, deletable: false },
    )

    expect(event).toEqual({
      kind: 'entry',
      key: 'entry-3',
      id: 3,
      title: 'Tournament',
      content: 'Bring your own mouse',
      start,
      end,
      editable: true,
      deletable: false,
      color: 'event-running',
      status: 'running',
      timed: true,
    })
  })

  it('should turn a tournament into an event drawn half an hour long that cannot be edited', () => {
    vi.useFakeTimers({
      now: new Date('2026-10-16T12:00:00.000Z'),
      toFake: ['Date'],
    })

    const event = toTimetableEvent(
      {
        kind: 'tournament',
        tournamentId: 7,
        title: 'Rocket League Cup',
        start: start.toISOString(),
        checkInOpen: false,
        progress: 'notStarted',
        gameName: 'Rocket League',
      },
      { editable: true, deletable: true },
    )

    expect(event).toEqual({
      kind: 'tournament',
      key: 'tournament-7',
      tournamentId: 7,
      title: 'Rocket League Cup',
      gameName: 'Rocket League',
      checkInOpen: false,
      progress: 'notStarted',
      start,
      end: new Date('2026-10-16T13:30:00.000Z'),
      editable: false,
      deletable: false,
      color: 'event-upcoming',
      status: 'upcoming',
      timed: true,
    })
  })
})

describe('getTimetableEntryStatus of a tournament', () => {
  const tournament: TimetableTournament = {
    kind: 'tournament',
    tournamentId: 7,
    title: 'Rocket League Cup',
    start: start.toISOString(),
    checkInOpen: false,
    progress: 'notStarted',
    gameName: null,
  }

  it.each([
    ['2026-10-16T12:00:00.000Z', false, 'upcoming'],
    ['2026-10-16T12:00:00.000Z', true, 'running'],
    ['2026-10-16T13:15:00.000Z', false, 'running'],
    ['2026-10-16T14:00:00.000Z', false, 'past'],
    ['2026-10-16T14:00:00.000Z', true, 'running'],
  ])(
    'should call a tournament at %s with check-in open %s %s',
    (now, checkInOpen, status) => {
      expect(
        getTimetableEntryStatus({ ...tournament, checkInOpen }, new Date(now)),
      ).toBe(status)
    },
  )

  it.each([
    ['2026-10-16T12:00:00.000Z', 'running', 'running'],
    ['2026-10-16T14:00:00.000Z', 'running', 'running'],
    ['2026-10-16T12:00:00.000Z', 'done', 'past'],
    ['2026-10-16T13:15:00.000Z', 'done', 'past'],
  ] as const)(
    'should call a tournament at %s that is %s %s, as the organizers may start or finish it early',
    (now, progress, status) => {
      expect(
        getTimetableEntryStatus({ ...tournament, progress }, new Date(now)),
      ).toBe(status)
    },
  )

  it('should keep a finished tournament past as the clock moves on', () => {
    const event = toTimetableEvent(
      { ...tournament, progress: 'done' },
      { editable: false, deletable: false },
      new Date('2026-10-16T12:00:00.000Z'),
    )

    expect(
      withTimetableEventStatus(event, new Date('2026-10-16T13:10:00.000Z')),
    ).toMatchObject({ status: 'past', color: 'event-past' })
  })

  it('should keep a tournament running while its check-in is open', () => {
    const event = toTimetableEvent(
      { ...tournament, checkInOpen: true },
      { editable: false, deletable: false },
      new Date('2026-10-16T12:00:00.000Z'),
    )

    expect(
      withTimetableEventStatus(event, new Date('2026-10-16T15:00:00.000Z')),
    ).toMatchObject({ status: 'running', color: 'event-running' })
  })
})

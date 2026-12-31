import { afterEach, describe, expect, it, vi } from 'vitest'
import toTimetableEvent, { getTimetableEventStatus } from './toTimetableEvent'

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
})

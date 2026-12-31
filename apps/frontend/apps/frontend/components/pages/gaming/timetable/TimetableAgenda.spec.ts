// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { screen, within } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import renderComponent from '~~/tests/utils/renderComponent'
import useSettings from '~/composables/useSettings'
import type { TimetableEvent } from './formTimetable/formTimetable.props'
import TimetableAgenda from './TimetableAgenda.vue'

const createEvent = (
  id: number,
  title: string,
  start: Date,
  overrides: Partial<TimetableEvent> = {},
): TimetableEvent => ({
  id,
  title,
  content: '',
  start,
  end: new Date(start.getTime() + 60 * 60 * 1000),
  editable: false,
  deletable: false,
  status: 'upcoming',
  timed: true,
  ...overrides,
})

// handed over out of order, as the api does not sort them. 11:00, 18:00 and 10:00 in Europe/Berlin, the time zone of
// the LAN party unless a spec sets another
const events = [
  createEvent(3, 'Award ceremony', new Date('2026-10-17T09:00:00Z')),
  createEvent(2, 'Tournament', new Date('2026-10-16T16:00:00Z')),
  createEvent(1, 'Opening', new Date('2026-10-16T08:00:00Z')),
]

const renderAgenda = (agendaEvents = events) => {
  return renderComponent(TimetableAgenda, {
    props: { events: agendaEvents },
  })
}

describe('TimetableAgenda', () => {
  it('should list the events in order under the day they start on', () => {
    renderAgenda()

    const days = screen.getAllByTestId('timetable-agenda-day')
    expect(
      days.map((day) => within(day).getByRole('heading').textContent),
    ).toEqual([
      `dayHeading ${events[2].start.toISOString()}`,
      `dayHeading ${events[0].start.toISOString()}`,
    ])
    expect(days[0]).toHaveTextContent(/Opening.*Tournament/)
    expect(days[1]).toHaveTextContent('Award ceremony')
  })

  // 23:30 and 00:30 in Berlin, 17:30 and 18:30 of the same day in New York
  it.each([
    ['Europe/Berlin', 2],
    ['America/New_York', 1],
  ])(
    'should group the events by the days of %s, the time zone of the LAN party',
    (timeZone, dayCount) => {
      useSettings().settings.value.config.timeZone = timeZone

      renderAgenda([
        createEvent(1, 'Night match', new Date('2026-10-16T21:30:00Z')),
        createEvent(2, 'Midnight snack', new Date('2026-10-16T22:30:00Z')),
      ])

      expect(screen.getAllByTestId('timetable-agenda-day')).toHaveLength(
        dayCount,
      )
    },
  )

  it('should say so when there are no events', () => {
    renderAgenda([])

    expect(screen.getByText('pages.timetable.empty')).toBeInTheDocument()
  })

  it.each(['edit', 'delete'] as const)(
    'should pass on the %s of an event',
    async (eventName) => {
      const editableEvent = createEvent(4, 'Pizza', new Date(2026, 9, 16), {
        editable: true,
        deletable: true,
      })
      const view = renderAgenda([editableEvent])

      await userEvent.click(screen.getByTestId(`button-${eventName}`))

      expect(view.emitted(eventName)).toEqual([[editableEvent]])
    },
  )
})

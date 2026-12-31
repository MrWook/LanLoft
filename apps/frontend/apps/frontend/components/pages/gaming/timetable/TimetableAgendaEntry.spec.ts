// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { screen } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import renderComponent from '~~/tests/utils/renderComponent'
import useSettings from '~/composables/useSettings'
import type { TimetableEvent } from './formTimetable/formTimetable.props'
import TimetableAgendaEntry from './TimetableAgendaEntry.vue'

const event: TimetableEvent = {
  id: 3,
  title: 'Tournament',
  content: 'Bring your own mouse',
  // 18:00 to 20:30 in the time zone of the LAN party, Europe/Berlin unless a spec sets another
  start: new Date('2026-10-16T16:00:00Z'),
  end: new Date('2026-10-16T18:30:00Z'),
  editable: false,
  deletable: false,
  color: 'cyan-darken-4',
  status: 'upcoming',
  timed: true,
}

const renderEntry = (
  overrides: Partial<TimetableEvent> = {},
  props: { showDay?: boolean } = {},
) => {
  return renderComponent(TimetableAgendaEntry, {
    props: { event: { ...event, ...overrides }, ...props },
  })
}

describe('TimetableAgendaEntry', () => {
  it('should show the time, title and details of the event', () => {
    renderEntry()

    expect(screen.getByTestId('timetable-agenda-time')).toHaveTextContent(
      '18:00 – 20:30',
    )
    expect(screen.getByText('Tournament')).toBeInTheDocument()
    expect(screen.getByText('Bring your own mouse')).toBeInTheDocument()
  })

  it('should show the time in the time zone of the LAN party', () => {
    useSettings().settings.value.config.timeZone = 'America/New_York'

    renderEntry()

    expect(screen.getByTestId('timetable-agenda-time')).toHaveTextContent(
      '12:00 – 14:30',
    )
  })

  it('should put the weekday in front of the time when asked to', () => {
    renderEntry({}, { showDay: true })

    expect(screen.getByTestId('timetable-agenda-time')).toHaveTextContent(
      `weekDayShort ${event.start.toISOString()} 18:00 – 20:30`,
    )
  })

  it.each([
    ['running', 'pages.timetable.legend.running', 'bg-green-darken-3'],
    ['past', 'pages.timetable.legend.past', 'bg-grey-darken-3'],
  ] as const)(
    'should name the status %s in a chip of its color',
    (status, text, colorClass) => {
      renderEntry({ status })

      expect(screen.getByTestId('timetable-agenda-status')).toHaveTextContent(
        text,
      )
      expect(screen.getByTestId('timetable-agenda-status')).toHaveClass(
        colorClass,
      )
    },
  )

  it('should not name the status of an upcoming event, the usual case', () => {
    renderEntry()

    expect(
      screen.queryByTestId('timetable-agenda-status'),
    ).not.toBeInTheDocument()
  })

  it('should show no buttons without permissions', () => {
    renderEntry()

    expect(screen.queryByTestId('button-edit')).not.toBeInTheDocument()
    expect(screen.queryByTestId('button-delete')).not.toBeInTheDocument()
  })

  it.each([
    ['button-edit', 'edit'],
    ['button-delete', 'delete'],
  ] as const)(
    'should emit the event when %s is clicked',
    async (testId, eventName) => {
      const view = renderEntry({ editable: true, deletable: true })

      await userEvent.click(screen.getByTestId(testId))

      expect(view.emitted(eventName)).toEqual([
        [{ ...event, editable: true, deletable: true }],
      ])
    },
  )
})

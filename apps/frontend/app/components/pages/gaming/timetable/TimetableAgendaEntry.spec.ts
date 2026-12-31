// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { screen } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import renderComponent from '~~/tests/utils/renderComponent'
import useSettings from '~/composables/useSettings'
import type {
  TimetableEntryEvent,
  TimetableTournamentEvent,
} from './formTimetable/formTimetable.props'
import TimetableAgendaEntry from './TimetableAgendaEntry.vue'

const event: TimetableEntryEvent = {
  kind: 'entry',
  key: 'entry-3',
  id: 3,
  title: 'Tournament',
  content: 'Bring your own mouse',
  // 18:00 to 20:30 in the time zone of the LAN party, Europe/Berlin unless a spec sets another
  start: new Date('2026-10-16T16:00:00Z'),
  end: new Date('2026-10-16T18:30:00Z'),
  editable: false,
  deletable: false,
  color: 'event-upcoming',
  status: 'upcoming',
  timed: true,
}

const renderEntry = (
  overrides: Partial<TimetableEntryEvent> = {},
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
    ['running', 'pages.timetable.legend.running', 'bg-event-running'],
    ['past', 'pages.timetable.legend.past', 'bg-event-past'],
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

  it('should show no bell unless the event is remindable', () => {
    renderEntry({ reminded: true })

    expect(screen.queryByTestId('timetable-remind')).not.toBeInTheDocument()
  })

  it('should show the bell as set for a reminded event and emit remind', async () => {
    const view = renderEntry({ remindable: true, reminded: true })

    const bell = screen.getByTestId('timetable-remind')
    expect(bell).toHaveAttribute('aria-pressed', 'true')
    await userEvent.click(bell)

    expect(view.emitted('remind')).toEqual([
      [{ ...event, remindable: true, reminded: true }],
    ])
  })

  it('should show the bell as not set for an event without a reminder', () => {
    renderEntry({ remindable: true, reminded: false })

    expect(screen.getByTestId('timetable-remind')).toHaveAttribute(
      'aria-pressed',
      'false',
    )
  })
})

// 18:00 in Berlin, drawn half an hour long
const tournament: TimetableTournamentEvent = {
  kind: 'tournament',
  key: 'tournament-7',
  tournamentId: 7,
  title: 'Rocket League Cup',
  gameName: 'Rocket League',
  checkInOpen: false,
  progress: 'notStarted',
  start: new Date('2026-10-16T16:00:00Z'),
  end: new Date('2026-10-16T16:30:00Z'),
  editable: false,
  deletable: false,
  color: 'event-upcoming',
  status: 'upcoming',
  timed: true,
}

const renderTournament = (
  overrides: Partial<TimetableTournamentEvent> = {},
) => {
  return renderComponent(TimetableAgendaEntry, {
    props: { event: { ...tournament, ...overrides } },
  })
}

describe('TimetableAgendaEntry of a tournament', () => {
  it('should show a tournament with a trophy and link it', () => {
    renderTournament()

    expect(screen.getByTestId('timetable-agenda-trophy')).toHaveAttribute(
      'aria-label',
      'pages.timetable.tournament',
    )
    expect(
      screen.getByRole('link', { name: 'Rocket League Cup' }),
    ).toHaveAttribute('href', '/gaming/tournaments/7')
    expect(screen.getByText('Rocket League')).toBeInTheDocument()
    // a tournament has a start and no end
    expect(screen.getByTestId('timetable-agenda-time')).toHaveTextContent(
      /^18:00$/,
    )
    // the search leads to the tournament's own page, not to its start in the timetable
    expect(screen.getByTestId('timetable-agenda-entry')).not.toHaveAttribute(
      'data-highlight-id',
    )
  })

  it('should show check-in open instead of the status', () => {
    renderTournament({ checkInOpen: true, status: 'running' })

    expect(screen.getByTestId('timetable-agenda-check-in')).toHaveTextContent(
      'pages.timetable.checkInOpen',
    )
    expect(
      screen.queryByTestId('timetable-agenda-status'),
    ).not.toBeInTheDocument()
  })

  it('should not show check-in open while it is closed', () => {
    renderTournament()

    expect(
      screen.queryByTestId('timetable-agenda-check-in'),
    ).not.toBeInTheDocument()
  })

  it('should emit remind from the bell of a tournament', async () => {
    const view = renderTournament({ remindable: true })

    await userEvent.click(screen.getByTestId('timetable-remind'))

    expect(view.emitted('remind')).toEqual([
      [{ ...tournament, remindable: true }],
    ])
  })
})

describe('TimetableAgendaEntry highlight', () => {
  it('should carry the id for the highlight link', () => {
    renderEntry()

    const entry = screen.getByTestId('timetable-agenda-entry')
    expect(entry).toHaveAttribute('data-highlight-id', '3')
    expect(entry).not.toHaveClass('is-highlighted')
  })

  it('should be marked while the event is highlighted', () => {
    renderEntry({ highlighted: true })

    expect(screen.getByTestId('timetable-agenda-entry')).toHaveClass(
      'is-highlighted',
    )
  })
})

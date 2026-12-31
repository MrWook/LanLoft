// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { screen, waitFor } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import renderComponent from '~~/tests/utils/renderComponent'
import useSettings from '~/composables/useSettings'
import type {
  TimetableEntryEvent,
  TimetableTournamentEvent,
} from './formTimetable.props'
import FormTimetableEventMenu from './FormTimetableEventMenu.vue'

const event: TimetableEntryEvent = {
  kind: 'entry',
  key: 'entry-3',
  id: 3,
  title: 'Tournament',
  content: 'Bring your own mouse',
  // 18:00 to 20:30 in Berlin, the zone of the party
  start: new Date('2026-10-16T16:00:00Z'),
  end: new Date('2026-10-16T18:30:00Z'),
  deletable: true,
  editable: true,
  color: 'cyan',
  timed: true,
}

// What the menu emits, without the calendar specific fields
const emittedEvent = {
  kind: 'entry',
  key: 'entry-3',
  id: 3,
  title: 'Tournament',
  content: 'Bring your own mouse',
  start: event.start,
  end: event.end,
  timed: true,
}

const renderMenu = (overrides: Partial<TimetableEntryEvent> = {}) => {
  return renderComponent(FormTimetableEventMenu, {
    props: { event: { ...event, ...overrides } },
  })
}

const openMenu = async () => {
  await userEvent.click(screen.getByText('Tournament'))
  return await screen.findByTestId('layout-widget')
}

describe('FormTimetableEventMenu', () => {
  it.each([
    ['running', 'pages.timetable.legend.running'],
    ['past', 'pages.timetable.legend.past'],
  ] as const)('should name the status %s next to the time', (status, text) => {
    renderMenu({ status })

    expect(screen.getByTestId('timetable-event-status')).toHaveTextContent(text)
  })

  it.each([['upcoming' as const], [undefined]])(
    'should not name the status %s, the usual case',
    (status) => {
      renderMenu({ status })

      expect(
        screen.queryByTestId('timetable-event-status'),
      ).not.toBeInTheDocument()
    },
  )

  it('should render the title, time and content of the event', () => {
    renderMenu()

    expect(screen.getByText('Tournament')).toBeInTheDocument()
    expect(screen.getByText(/18:00 - 20:30/)).toBeInTheDocument()
    expect(screen.getByText('Bring your own mouse')).toBeInTheDocument()
    expect(screen.queryByTestId('layout-widget')).not.toBeInTheDocument()
  })

  it('should open the details of the event on click', async () => {
    renderMenu()

    const details = await openMenu()

    expect(details).toHaveTextContent('Tournament')
    expect(details).toHaveTextContent('Bring your own mouse')
    expect(details).toHaveTextContent('form.close')
  })

  it.each([
    [{ editable: true, deletable: true }, ['button-edit', 'button-delete'], []],
    [{ editable: true, deletable: false }, ['button-edit'], ['button-delete']],
    [{ editable: false, deletable: true }, ['button-delete'], ['button-edit']],
    [
      { editable: false, deletable: false },
      [],
      ['button-edit', 'button-delete'],
    ],
  ])(
    'should show the buttons allowed by %j',
    async (permissions, shown, hidden) => {
      renderMenu(permissions)

      await openMenu()

      shown.forEach((testId) => {
        expect(screen.getByTestId(testId)).toBeInTheDocument()
      })
      hidden.forEach((testId) => {
        expect(screen.queryByTestId(testId)).not.toBeInTheDocument()
      })
    },
  )

  it('should show the edit button in front of the delete button', async () => {
    renderMenu({ editable: true, deletable: true })

    await openMenu()

    expect(
      screen
        .getByTestId('button-edit')
        .compareDocumentPosition(screen.getByTestId('button-delete')),
    ).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
  })

  it.each([
    ['button-edit', 'edit'],
    ['button-delete', 'delete'],
  ])(
    'should close the details and emit the event on %s',
    async (testId, eventName) => {
      const view = renderMenu()
      await openMenu()

      await userEvent.click(screen.getByTestId(testId))

      expect(view.emitted(eventName)).toEqual([[emittedEvent]])
      await waitFor(() => {
        expect(screen.queryByTestId('layout-widget')).not.toBeVisible()
      })
    },
  )

  it('should show the times in the zone of the party', () => {
    useSettings().settings.value.config.timeZone = 'America/New_York'

    renderMenu()

    expect(screen.getByText(/12:00 - 14:30/)).toBeInTheDocument()
  })

  it.each([['{Enter}'], [' ']])(
    'should open the details from the keyboard with %s',
    async (key) => {
      renderMenu()
      const entry = screen.getByTestId('timetable-event')
      expect(entry).toHaveAttribute('tabindex', '0')
      expect(entry).toHaveAttribute('role', 'button')

      entry.focus()
      await userEvent.keyboard(key)

      expect(await screen.findByTestId('layout-widget')).toBeVisible()
      expect(entry).toHaveAttribute('aria-expanded', 'true')
    },
  )

  it('should show the bell on an entry with a reminder', () => {
    renderMenu({ remindable: true, reminded: true })

    expect(screen.getByTestId('timetable-event-reminded')).toHaveAttribute(
      'aria-label',
      'pages.timetable.remind.isSet',
    )
  })

  it('should show no bell on an entry without a reminder', () => {
    renderMenu({ remindable: true, reminded: false })

    expect(
      screen.queryByTestId('timetable-event-reminded'),
    ).not.toBeInTheDocument()
  })

  it('should close the details without emitting', async () => {
    const view = renderMenu()
    await openMenu()

    await userEvent.click(screen.getByRole('button', { name: 'form.close' }))

    await waitFor(() => {
      expect(screen.queryByTestId('layout-widget')).not.toBeVisible()
    })
    expect(view.emitted('edit')).toBeUndefined()
    expect(view.emitted('delete')).toBeUndefined()
  })

  it('should show no bell in the details unless the event is remindable', async () => {
    renderMenu()
    await openMenu()

    expect(screen.queryByTestId('timetable-remind')).not.toBeInTheDocument()
  })

  it('should emit remind from the bell and keep the details open', async () => {
    const view = renderMenu({ remindable: true, reminded: true })
    await openMenu()

    const bell = screen.getByTestId('timetable-remind')
    expect(bell).toHaveAttribute('aria-pressed', 'true')
    await userEvent.click(bell)

    expect(view.emitted('remind')).toEqual([
      [expect.objectContaining({ id: 3, remindable: true })],
    ])
    expect(screen.getByTestId('layout-widget')).toBeVisible()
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
  timed: true,
}

const renderTournament = (
  overrides: Partial<TimetableTournamentEvent> = {},
) => {
  return renderComponent(FormTimetableEventMenu, {
    props: { event: { ...tournament, ...overrides } },
  })
}

describe('FormTimetableEventMenu of a tournament', () => {
  it('should show a tournament with a trophy and link it', async () => {
    renderTournament()

    expect(screen.getByTestId('timetable-event-trophy')).toHaveAttribute(
      'aria-label',
      'pages.timetable.tournament',
    )
    // a tournament has a start and no end
    expect(screen.getByTestId('timetable-event-time')).toHaveTextContent(
      /^18:00$/,
    )
    expect(screen.getByTestId('timetable-event')).not.toHaveAttribute(
      'data-highlight-id',
    )
    await userEvent.click(screen.getByText('Rocket League Cup'))
    const details = await screen.findByTestId('layout-widget')
    expect(details).toHaveTextContent('Rocket League')
    expect(
      screen.getByRole('link', { name: 'pages.timetable.openTournament' }),
    ).toHaveAttribute('href', '/gaming/tournaments/7')
  })

  it('should show check-in open', () => {
    renderTournament({ checkInOpen: true, status: 'running' })

    expect(screen.getByTestId('timetable-event-status')).toHaveTextContent(
      'pages.timetable.checkInOpen',
    )
  })

  it('should emit remind from the bell of a tournament', async () => {
    const view = renderTournament({ remindable: true })
    await userEvent.click(screen.getByText('Rocket League Cup'))
    await screen.findByTestId('layout-widget')

    await userEvent.click(screen.getByTestId('timetable-remind'))

    expect(view.emitted('remind')).toEqual([
      [expect.objectContaining({ tournamentId: 7, remindable: true })],
    ])
  })
})

describe('FormTimetableEventMenu highlight', () => {
  it('should carry the id for the highlight link', () => {
    renderMenu()

    const entry = screen.getByText('Tournament').closest('.timetable-event')
    expect(entry).toHaveAttribute('data-highlight-id', '3')
    expect(entry).not.toHaveClass('is-highlighted')
  })

  it('should be marked while the event is highlighted', () => {
    renderMenu({ highlighted: true })

    expect(
      screen.getByText('Tournament').closest('.timetable-event'),
    ).toHaveClass('is-highlighted')
  })
})

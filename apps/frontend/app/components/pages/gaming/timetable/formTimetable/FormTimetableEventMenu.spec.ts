// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { screen, waitFor } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import renderComponent from '~~/tests/utils/renderComponent'
import type { TimetableEvent } from './formTimetable.props'
import FormTimetableEventMenu from './FormTimetableEventMenu.vue'

const event: TimetableEvent = {
  id: 3,
  title: 'Tournament',
  content: 'Bring your own mouse',
  start: new Date(2026, 9, 16, 18, 0),
  end: new Date(2026, 9, 16, 20, 30),
  deletable: true,
  editable: true,
  color: 'cyan',
  timed: true,
}

// What the menu emits, without the calendar specific fields
const emittedEvent = {
  id: 3,
  title: 'Tournament',
  content: 'Bring your own mouse',
  start: event.start,
  end: event.end,
}

const renderMenu = (overrides: Partial<TimetableEvent> = {}) => {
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
    expect(details).toHaveTextContent('form.cancel')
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

  it('should close the details on cancel without emitting', async () => {
    const view = renderMenu()
    await openMenu()

    await userEvent.click(screen.getByRole('button', { name: 'form.cancel' }))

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

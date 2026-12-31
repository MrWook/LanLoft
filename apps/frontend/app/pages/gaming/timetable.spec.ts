// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { computed, defineComponent, h, ref, type PropType } from 'vue'
import { screen } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import type {
  ListTimetablePayloadSchema,
  TimetableActivity,
  TimetableTournament,
} from '@repo/shared/src/api/gaming/timetable/listTimetable.schema'
import { renderAsyncComponent } from '~~/tests/utils/renderComponent'
import { flushPromises } from '@vue/test-utils'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import {
  publishLiveUpdate,
  setLiveUpdatesConnected,
} from '~~/tests/utils/liveUpdates'
import useTimetable from '~/composables/pages/gaming/useTimetable'
import useSettings from '~/composables/useSettings'
import type { TimetableEvent } from '~/components/pages/gaming/timetable/formTimetable/formTimetable.props'
import pollInterval from '~/utils/pollInterval'
import Timetable from './timetable.vue'
import { pageTitle } from '~~/tests/utils/pageTitle'

vi.mock('~/composables/pages/gaming/useTimetable', () => ({
  default: vi.fn(),
}))

const now = new Date('2026-10-16T14:00:00.000Z')

const entries: TimetableActivity[] = [
  {
    kind: 'entry',
    id: 1,
    title: 'Opening',
    details: 'Welcome',
    start: '2026-10-16T10:00:00.000Z',
    end: '2026-10-16T11:00:00.000Z',
  },
  {
    kind: 'entry',
    id: 2,
    title: 'CS2 Tournament',
    details: 'Bring a team',
    start: '2026-10-16T13:00:00.000Z',
    end: '2026-10-16T16:00:00.000Z',
  },
  {
    kind: 'entry',
    id: 3,
    title: 'Quake Duel',
    details: '',
    start: '2026-10-16T18:00:00.000Z',
    end: '2026-10-16T19:00:00.000Z',
  },
]

// starts at 17:00, after the now of the tests
const tournament: TimetableTournament = {
  kind: 'tournament',
  tournamentId: 7,
  title: 'Rocket League Cup',
  start: '2026-10-16T17:00:00.000Z',
  checkInOpen: false,
  progress: 'notStarted',
  gameName: 'Rocket League',
}

const addedEntry: TimetableActivity = {
  kind: 'entry',
  id: 4,
  title: 'Pizza',
  details: 'Margherita',
  start: '2026-10-16T20:00:00.000Z',
  end: '2026-10-16T21:00:00.000Z',
}

const editedEntry: TimetableActivity = {
  kind: 'entry',
  id: 2,
  title: 'CS2 Finals',
  details: 'Best of three',
  start: '2026-10-16T15:00:00.000Z',
  end: '2026-10-16T17:00:00.000Z',
}

// Shows the events the page hands to the calendar and lets a test emit its events
const FormTimetable = defineComponent({
  props: {
    events: { type: Array as PropType<TimetableEvent[]>, required: true },
    now: { type: Date, required: true },
  },
  emits: ['edit', 'delete', 'remind'],
  setup: (props, { emit }) => {
    const edit = (event: TimetableEvent) => {
      emit('edit', event)
    }
    const remove = (event: TimetableEvent) => {
      emit('delete', event)
    }
    return () =>
      h('ul', { 'data-now': props.now.toISOString() }, [
        ...props.events.map((event) =>
          h(
            'li',
            {
              'data-testid': `event-${event.key}`,
              'data-highlight-id':
                event.kind === 'entry' ? event.id : undefined,
            },
            [
              h('span', { 'data-testid': 'event-data' }, JSON.stringify(event)),
              h(
                'button',
                {
                  onClick: () => {
                    edit(event)
                  },
                },
                `edit ${event.title}`,
              ),
              h(
                'button',
                {
                  onClick: () => {
                    remove(event)
                  },
                },
                `delete ${event.title}`,
              ),
              // the bell of the real calendar, in the state the page hands it
              event.remindable
                ? h(
                    'button',
                    {
                      'aria-pressed': event.reminded,
                      'onClick': () => {
                        emit('remind', event)
                      },
                    },
                    `bell ${event.title}`,
                  )
                : null,
            ],
          ),
        ),
      ])
  },
})

// Shows the entry the page hands to the dialog and lets a test emit its events
const DialogTimetableEvent = defineComponent({
  props: {
    modelValue: { type: Boolean, default: false },
    data: { type: Object, default: undefined },
  },
  emits: ['save', 'edit'],
  setup: (props, { emit }) => {
    const save = () => {
      emit('save', addedEntry)
    }
    const edit = () => {
      emit('edit', editedEntry)
    }
    return () =>
      h('div', [
        'event dialog mounted',
        props.modelValue
          ? h('div', { 'data-testid': 'dialog-timetable-event' }, [
              h(
                'span',
                { 'data-testid': 'dialog-data' },
                JSON.stringify(props.data ?? null),
              ),
              h('button', { onClick: save }, 'dialog save'),
              h('button', { onClick: edit }, 'dialog edit'),
            ])
          : null,
      ])
  },
})

interface Permissions {
  isAllowedToAdd?: boolean
  isAllowedToUpdate?: boolean
  isAllowedToDelete?: boolean
  isAllowedToRemind?: boolean
  isAllowedToRemindTournament?: boolean
  reminders?: number[]
  tournamentReminders?: number[]
}

const mockTimetable = (
  permissions: Permissions = {},
  list: ListTimetablePayloadSchema = entries,
) => {
  const $timetable = {
    apiList: vi.fn().mockResolvedValue(list),
    apiListReminders: vi.fn(),
    apiCreate: vi.fn(),
    apiUpdate: vi.fn(),
    apiDelete: vi.fn().mockResolvedValue({}),
    isAllowedToAdd: computed(() => permissions.isAllowedToAdd ?? false),
    isAllowedToUpdate: computed(() => permissions.isAllowedToUpdate ?? false),
    isAllowedToDelete: computed(() => permissions.isAllowedToDelete ?? false),
    isAllowedToRemind: computed(() => permissions.isAllowedToRemind ?? false),
    isAllowedToRemindTournament: computed(
      () => permissions.isAllowedToRemindTournament ?? false,
    ),
    reminders: ref(new Set(permissions.reminders ?? [])),
    tournamentReminders: ref(new Set(permissions.tournamentReminders ?? [])),
    loadReminders: vi.fn().mockResolvedValue(undefined),
    toggleReminder: vi.fn().mockResolvedValue(undefined),
    toggleTournamentReminder: vi.fn().mockResolvedValue(undefined),
  }
  vi.mocked(useTimetable).mockReturnValue($timetable)
  return $timetable
}

// The list shown instead of the calendar on narrow screens
const TimetableAgenda = defineComponent({
  props: {
    events: { type: Array as PropType<TimetableEvent[]>, required: true },
  },
  emits: ['edit', 'delete', 'remind'],
  setup: (props, { emit }) => {
    return () =>
      h(
        'div',
        { 'data-testid': 'agenda' },
        props.events.flatMap((event) => [
          h(
            'button',
            {
              onClick: () => {
                emit('edit', event)
              },
            },
            `agenda edit ${event.title}`,
          ),
          ...(event.remindable
            ? [
                h(
                  'button',
                  {
                    onClick: () => {
                      emit('remind', event)
                    },
                  },
                  `agenda bell ${event.title}`,
                ),
              ]
            : []),
        ]),
      )
  },
})

const renderPage = () =>
  renderAsyncComponent(Timetable, {
    global: { stubs: { FormTimetable, TimetableAgenda, DialogTimetableEvent } },
  })

// as JSON, with the dates as strings, for each kind on its own
type ShownEvent = TimetableEvent extends infer Event
  ? Event extends TimetableEvent
    ? Omit<Event, 'start' | 'end'> & { start: string; end: string }
    : never
  : never

const shownEvents = () => {
  return screen
    .queryAllByTestId('event-data')
    .map((event) => JSON.parse(event.textContent) as ShownEvent)
}

const shownEvent = (id: number) => {
  return shownEvents().find(
    (event) => event.kind === 'entry' && event.id === id,
  )
}

const deleteOpening = async () => {
  await userEvent.click(screen.getByRole('button', { name: 'delete Opening' }))
  await userEvent.click(
    await screen.findByRole('button', { name: 'form.delete' }),
  )
}

describe('timetable page', () => {
  beforeEach(() => {
    // The color of an event depends on the current time
    vi.useFakeTimers({ now, toFake: ['Date'] })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('should set the page title', async () => {
    mockTimetable()

    await renderPage()

    expect(pageTitle()).toBe('menu.general.timetable')
  })

  it('should show the entries as calendar events', async () => {
    mockTimetable()

    await renderPage()

    expect(shownEvents()).toEqual([
      {
        kind: 'entry',
        key: 'entry-1',
        id: 1,
        title: 'Opening',
        content: 'Welcome',
        start: '2026-10-16T10:00:00.000Z',
        end: '2026-10-16T11:00:00.000Z',
        deletable: false,
        editable: false,
        remindable: false,
        reminded: false,
        highlighted: false,
        color: 'event-past',
        status: 'past',
        timed: true,
      },
      expect.objectContaining({ id: 2, content: 'Bring a team' }),
      expect.objectContaining({ id: 3, content: '' }),
    ])
  })

  it.each([
    [1, 'event-past', 'past'],
    [2, 'event-running', 'running'],
    [3, 'event-upcoming', 'upcoming'],
  ])('should color event %s %s while it is %s', async (id, color) => {
    mockTimetable()

    await renderPage()

    expect(shownEvent(id)?.color).toBe(color)
  })

  it.each([
    [1, 'past'],
    [2, 'running'],
    [3, 'upcoming'],
  ])('should hand event %s its status %s', async (id, status) => {
    mockTimetable()

    await renderPage()

    expect(shownEvent(id)?.status).toBe(status)
  })

  it.each([
    [1, 'past'],
    [2, 'running'],
    [3, 'upcoming'],
  ])(
    'should explain the color of event %s in the legend as %s',
    async (id, status) => {
      mockTimetable()

      await renderPage()

      const legendEntry = screen.getByTestId(`timetable-legend-${status}`)
      expect(legendEntry).toHaveClass(`bg-${shownEvent(id)?.color}`)
      expect(legendEntry).toHaveTextContent(`pages.timetable.legend.${status}`)
    },
  )

  it.each([
    [{}, false, false],
    [{ isAllowedToUpdate: true }, true, false],
    [{ isAllowedToDelete: true }, false, true],
  ])(
    'should let the events be edited and deleted with the permissions %o',
    async (permissions, editable, deletable) => {
      mockTimetable(permissions)

      await renderPage()

      expect(shownEvent(1)).toMatchObject({ editable, deletable })
    },
  )

  it('should reload the entries every poll interval while the live updates are down', async () => {
    vi.useFakeTimers({ now, toFake: ['Date', 'setTimeout', 'clearTimeout'] })
    const $timetable = mockTimetable()
    await renderPage()
    $timetable.apiList.mockResolvedValue([editedEntry])

    await vi.advanceTimersByTimeAsync(pollInterval)

    expect($timetable.apiList).toHaveBeenCalledTimes(2)
    expect(shownEvents()).toEqual([
      expect.objectContaining({ id: 2, title: 'CS2 Finals' }),
    ])
  })

  it('should give an event the status of the current time, without a reload', async () => {
    vi.useFakeTimers({
      now,
      toFake: [
        'Date',
        'setTimeout',
        'clearTimeout',
        'setInterval',
        'clearInterval',
      ],
    })
    setLiveUpdatesConnected(true)
    const $timetable = mockTimetable()
    await renderPage()
    expect(shownEvent(3)?.status).toBe('upcoming')

    // the CS2 Tournament ended at 16:00, the Quake Duel starts at 18:00
    vi.setSystemTime(new Date('2026-10-16T18:00:00.000Z'))
    await vi.advanceTimersByTimeAsync(pollInterval)

    expect(shownEvent(2)?.status).toBe('past')
    expect(shownEvent(3)).toMatchObject({
      status: 'running',
      color: 'event-running',
    })
    expect($timetable.apiList).toHaveBeenCalledOnce()
  })

  it('should reload the entries on a live update', async () => {
    vi.useFakeTimers({ now, toFake: ['Date'] })
    const $timetable = mockTimetable()
    await renderPage()
    $timetable.apiList.mockResolvedValue([editedEntry])

    publishLiveUpdate(LiveUpdateTopic.TIMETABLE)
    await flushPromises()

    expect($timetable.apiList).toHaveBeenCalledTimes(2)
    expect(shownEvents()).toEqual([
      expect.objectContaining({ id: 2, title: 'CS2 Finals' }),
    ])
  })

  it('should reload the entries on a live update of the tournaments', async () => {
    const $timetable = mockTimetable()
    await renderPage()
    $timetable.apiList.mockResolvedValue([tournament])

    publishLiveUpdate(LiveUpdateTopic.TOURNAMENTS)
    await flushPromises()

    expect($timetable.apiList).toHaveBeenCalledTimes(2)
    expect(shownEvents()).toEqual([
      expect.objectContaining({ kind: 'tournament', tournamentId: 7 }),
    ])
  })

  it('should reload the entries once the tournaments are switched on or off', async () => {
    const $timetable = mockTimetable({}, [...entries, tournament])
    await renderPage()
    $timetable.apiList.mockResolvedValue(entries)
    const { settings } = useSettings()

    settings.value.config.timetableShowTournaments = false
    await flushPromises()

    expect($timetable.apiList).toHaveBeenCalledTimes(2)
    expect(shownEvents()).toEqual(
      entries.map(({ id }) => expect.objectContaining({ id }) as unknown),
    )

    settings.value.config.timetableShowTournaments = true
    await flushPromises()

    expect($timetable.apiList).toHaveBeenCalledTimes(3)
  })

  it('should show a tournament with a trophy and link it', async () => {
    mockTimetable({ isAllowedToUpdate: true, isAllowedToDelete: true }, [
      tournament,
    ])

    await renderPage()

    // the calendar draws a tournament half an hour long, it has a start and no end of its own
    expect(shownEvents()).toEqual([
      {
        kind: 'tournament',
        key: 'tournament-7',
        tournamentId: 7,
        title: 'Rocket League Cup',
        gameName: 'Rocket League',
        checkInOpen: false,
        progress: 'notStarted',
        start: '2026-10-16T17:00:00.000Z',
        end: '2026-10-16T17:30:00.000Z',
        deletable: false,
        editable: false,
        remindable: false,
        reminded: false,
        highlighted: false,
        color: 'event-upcoming',
        status: 'upcoming',
        timed: true,
      },
    ])
  })

  it('should show a tournament as running while its check-in is open', async () => {
    mockTimetable({}, [{ ...tournament, checkInOpen: true }])

    await renderPage()

    expect(shownEvents()).toEqual([
      expect.objectContaining({
        checkInOpen: true,
        progress: 'notStarted',
        status: 'running',
        color: 'event-running',
      }),
    ])
  })

  it('should remove all events once the reloaded list is empty', async () => {
    vi.useFakeTimers({ now, toFake: ['Date', 'setTimeout', 'clearTimeout'] })
    const $timetable = mockTimetable()
    await renderPage()
    $timetable.apiList.mockResolvedValue([])

    await vi.advanceTimersByTimeAsync(pollInterval)

    expect(shownEvents()).toEqual([])
  })

  it('should keep the events when reloading fails', async () => {
    vi.useFakeTimers({ now, toFake: ['Date', 'setTimeout', 'clearTimeout'] })
    const $timetable = mockTimetable()
    await renderPage()
    $timetable.apiList.mockResolvedValue(null)

    await vi.advanceTimersByTimeAsync(pollInterval)

    expect($timetable.apiList).toHaveBeenCalledTimes(2)
    expect(shownEvents()).toHaveLength(3)
  })

  it('should hand the calendar the clock of the page', async () => {
    mockTimetable()

    await renderPage()

    expect(screen.getByTestId('event-entry-1').closest('ul')).toHaveAttribute(
      'data-now',
      now.toISOString(),
    )
  })

  it('should tell a failed first load apart from an empty timetable and retry it', async () => {
    const $timetable = mockTimetable()
    $timetable.apiList.mockResolvedValueOnce(null)

    await renderPage()

    expect(screen.getByTestId('load-failed')).toBeInTheDocument()
    expect(shownEvents()).toEqual([])
    await userEvent.click(screen.getByTestId('load-failed-retry'))

    expect(await screen.findByTestId('event-entry-1')).toBeInTheDocument()
    expect(screen.queryByTestId('load-failed')).not.toBeInTheDocument()
  })

  it('should not show the add button without permission', async () => {
    mockTimetable({ isAllowedToUpdate: true })

    await renderPage()

    expect(screen.queryByTestId('dialog-open-add')).not.toBeInTheDocument()
  })

  it.each([
    [{}, false],
    [{ isAllowedToAdd: true }, true],
    [{ isAllowedToUpdate: true }, true],
    [{ isAllowedToDelete: true }, false],
  ])(
    'should mount the event dialog with the permissions %o: %s',
    async (permissions, isMounted) => {
      mockTimetable(permissions)

      await renderPage()

      expect(screen.queryByText('event dialog mounted') !== null).toBe(
        isMounted,
      )
    },
  )

  it('should open an empty dialog to add an event', async () => {
    mockTimetable({ isAllowedToAdd: true })
    await renderPage()

    await userEvent.click(screen.getByTestId('dialog-open-add'))

    expect(screen.getByTestId('dialog-data')).toHaveTextContent('null')
  })

  it('should show an added event', async () => {
    mockTimetable({ isAllowedToAdd: true })
    await renderPage()
    await userEvent.click(screen.getByTestId('dialog-open-add'))

    await userEvent.click(screen.getByRole('button', { name: 'dialog save' }))

    expect(shownEvent(4)).toEqual({
      kind: 'entry',
      key: 'entry-4',
      id: 4,
      title: 'Pizza',
      content: 'Margherita',
      start: '2026-10-16T20:00:00.000Z',
      end: '2026-10-16T21:00:00.000Z',
      deletable: false,
      editable: false,
      remindable: false,
      reminded: false,
      highlighted: false,
      color: 'event-upcoming',
      status: 'upcoming',
      timed: true,
    })
  })

  it('should show the calendar from the md breakpoint on and the list below it', async () => {
    mockTimetable()

    await renderPage()

    expect(screen.getByTestId('timetable-calendar')).toHaveClass(
      'd-none',
      'd-md-block',
    )
    expect(screen.getByTestId('timetable-list')).toHaveClass('d-md-none')
    expect(screen.getByTestId('timetable-list')).toContainElement(
      screen.getByTestId('agenda'),
    )
  })

  it('should open the dialog with the event to edit from the list as well', async () => {
    mockTimetable({ isAllowedToUpdate: true })
    await renderPage()

    await userEvent.click(
      screen.getByRole('button', { name: 'agenda edit CS2 Tournament' }),
    )

    expect(JSON.parse(screen.getByTestId('dialog-data').textContent)).toEqual(
      entries[1],
    )
  })

  it('should open the dialog with the event to edit', async () => {
    mockTimetable({ isAllowedToUpdate: true })
    await renderPage()

    await userEvent.click(
      screen.getByRole('button', { name: 'edit CS2 Tournament' }),
    )

    expect(JSON.parse(screen.getByTestId('dialog-data').textContent)).toEqual(
      entries[1],
    )
  })

  it('should show an edited event', async () => {
    mockTimetable({ isAllowedToUpdate: true })
    await renderPage()
    await userEvent.click(
      screen.getByRole('button', { name: 'edit CS2 Tournament' }),
    )

    await userEvent.click(screen.getByRole('button', { name: 'dialog edit' }))

    expect(shownEvent(2)).toMatchObject({
      title: 'CS2 Finals',
      content: 'Best of three',
      start: '2026-10-16T15:00:00.000Z',
      end: '2026-10-16T17:00:00.000Z',
    })
    expect(shownEvents()).toHaveLength(3)
  })

  it('should give an edited event the status of its new times', async () => {
    mockTimetable({ isAllowedToUpdate: true })
    await renderPage()
    expect(shownEvent(2)?.status).toBe('running')
    await userEvent.click(
      screen.getByRole('button', { name: 'edit CS2 Tournament' }),
    )

    // moved to 15:00, after now
    await userEvent.click(screen.getByRole('button', { name: 'dialog edit' }))

    expect(shownEvent(2)).toMatchObject({
      status: 'upcoming',
      color: 'event-upcoming',
    })
  })

  it('should name the event in the delete confirmation', async () => {
    mockTimetable({ isAllowedToDelete: true })
    await renderPage()

    await userEvent.click(
      screen.getByRole('button', { name: 'delete Opening' }),
    )

    expect(
      await screen.findByText('dialog.confirm.textNamed'),
    ).toBeInTheDocument()
    expect(useI18n().t).toHaveBeenCalledWith('dialog.confirm.textNamed', {
      name: 'Opening',
    })
  })

  it('should remove an event after confirming its deletion', async () => {
    const $timetable = mockTimetable({ isAllowedToDelete: true })
    await renderPage()

    await deleteOpening()

    expect($timetable.apiDelete).toHaveBeenCalledExactlyOnceWith(1)
    expect(shownEvents().map((event) => event.key)).toEqual([
      'entry-2',
      'entry-3',
    ])
  })

  it('should keep the event when deleting fails', async () => {
    const $timetable = mockTimetable({ isAllowedToDelete: true })
    $timetable.apiDelete.mockResolvedValue(null)
    await renderPage()

    await deleteOpening()

    expect($timetable.apiDelete).toHaveBeenCalledOnce()
    expect(shownEvents()).toHaveLength(3)
  })

  describe('reminders', () => {
    it('should show no bell without the permission', async () => {
      mockTimetable()

      await renderPage()

      expect(shownEvents().map((event) => event.remindable)).toEqual([
        false,
        false,
        false,
      ])
      expect(screen.queryByRole('button', { name: /bell/ })).toBeNull()
    })

    it('should not ask for the reminders without the permission', async () => {
      const $timetable = mockTimetable()

      await renderPage()

      // loadReminders itself returns without the permission, the page just asks
      expect($timetable.loadReminders).toHaveBeenCalledOnce()
    })

    it('should show a bell on the entries that have not started yet', async () => {
      mockTimetable({ isAllowedToRemind: true })

      await renderPage()

      // the Opening ended at 11:00 and the CS2 Tournament runs from 13:00, before now
      expect(shownEvents().map((event) => event.remindable)).toEqual([
        false,
        false,
        true,
      ])
      expect(
        screen.queryByRole('button', { name: 'bell Opening' }),
      ).not.toBeInTheDocument()
    })

    it('should show the bell of a reminded entry as set', async () => {
      mockTimetable({ isAllowedToRemind: true, reminders: [3] })

      await renderPage()

      expect(
        screen.getByRole('button', { name: 'bell Quake Duel' }),
      ).toHaveAttribute('aria-pressed', 'true')
      // the CS2 Tournament is running, so it has no bell
      expect(
        screen.queryByRole('button', { name: 'bell CS2 Tournament' }),
      ).not.toBeInTheDocument()
    })

    it.each([['bell'], ['agenda bell']])(
      'should toggle the reminder from the %s',
      async (name) => {
        const $timetable = mockTimetable({ isAllowedToRemind: true })
        await renderPage()

        await userEvent.click(
          screen.getByRole('button', { name: `${name} Quake Duel` }),
        )

        expect($timetable.toggleReminder).toHaveBeenCalledExactlyOnceWith(3)
      },
    )

    it('should set a reminder on a tournament with its own permission', async () => {
      const $timetable = mockTimetable(
        { isAllowedToRemindTournament: true, tournamentReminders: [7] },
        [...entries, tournament],
      )
      await renderPage()

      const bell = screen.getByRole('button', {
        name: 'bell Rocket League Cup',
      })
      expect(bell).toHaveAttribute('aria-pressed', 'true')
      // the permission of the tournaments rings no bell on an entry
      expect(
        screen.queryByRole('button', { name: 'bell Quake Duel' }),
      ).not.toBeInTheDocument()

      await userEvent.click(bell)

      expect(
        $timetable.toggleTournamentReminder,
      ).toHaveBeenCalledExactlyOnceWith(7)
      expect($timetable.toggleReminder).not.toHaveBeenCalled()
    })

    it('should keep the bell of a tournament while its check-in is open before its start', async () => {
      mockTimetable({ isAllowedToRemindTournament: true }, [
        { ...tournament, checkInOpen: true },
        {
          ...tournament,
          tournamentId: 8,
          title: 'Started Cup',
          start: '2026-10-16T13:30:00.000Z',
          checkInOpen: true,
          progress: 'notStarted',
        },
      ])

      await renderPage()

      // both count as running, but only the one before its start is reminded of yet
      expect(
        shownEvents().map((event) => [event.status, event.remindable]),
      ).toEqual([
        ['running', true],
        ['running', false],
      ])
      expect(
        screen.getByRole('button', { name: 'bell Rocket League Cup' }),
      ).toBeInTheDocument()
      expect(
        screen.queryByRole('button', { name: 'bell Started Cup' }),
      ).not.toBeInTheDocument()
    })

    it('should ring no bell on a tournament the organizers started or finished before its start', async () => {
      mockTimetable({ isAllowedToRemindTournament: true }, [
        { ...tournament, progress: 'running' },
        {
          ...tournament,
          tournamentId: 8,
          title: 'Finished Cup',
          progress: 'done',
        },
      ])

      await renderPage()

      // its reminder would never be sent, and the server refuses to set it
      expect(
        shownEvents().map((event) => [event.status, event.remindable]),
      ).toEqual([
        ['running', false],
        ['past', false],
      ])
      expect(screen.queryByRole('button', { name: /bell/ })).toBeNull()
    })

    it('should ring no bell on a tournament with the permission of the entries alone', async () => {
      mockTimetable({ isAllowedToRemind: true, reminders: [7] }, [tournament])

      await renderPage()

      expect(
        screen.queryByRole('button', { name: 'bell Rocket League Cup' }),
      ).not.toBeInTheDocument()
    })

    it('should take the bell away once the entry has started', async () => {
      vi.useFakeTimers({
        now,
        toFake: [
          'Date',
          'setTimeout',
          'clearTimeout',
          'setInterval',
          'clearInterval',
        ],
      })
      mockTimetable({ isAllowedToRemind: true })
      await renderPage()
      expect(shownEvent(3)?.remindable).toBe(true)

      vi.setSystemTime(new Date('2026-10-16T18:30:00.000Z'))
      await vi.advanceTimersByTimeAsync(pollInterval)

      expect(shownEvent(3)?.remindable).toBe(false)
    })
  })
})

describe('timetable page highlight', () => {
  it('should mark the event of the highlight query', async () => {
    mockTimetable()
    useRoute().query.highlight = '2'

    await renderPage()
    await flushPromises()

    expect(shownEvent(2)?.highlighted).toBe(true)
    expect(shownEvent(1)?.highlighted).toBe(false)
  })

  it('should mark no event without a highlight', async () => {
    mockTimetable()

    await renderPage()
    await flushPromises()

    expect(shownEvent(2)?.highlighted).toBe(false)
  })
})

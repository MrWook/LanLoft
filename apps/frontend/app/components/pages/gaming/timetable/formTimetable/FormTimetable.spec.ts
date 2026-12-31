// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, nextTick } from 'vue'
import { screen } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import renderComponent from '~~/tests/utils/renderComponent'
import useSettings from '~/composables/useSettings'
import { Language } from '~/types'
import { fromWallClock } from '~/utils/wallClock'
import type { TimetableEntryEvent } from './formTimetable.props'
import FormTimetable from './FormTimetable.vue'

// The times in Berlin, the zone of the party, with the offset of their own date: two hours ahead of UTC in October,
// one in December
const berlin = (wallClock: string) => fromWallClock(wallClock, 'Europe/Berlin')

const events: TimetableEntryEvent[] = [
  {
    kind: 'entry',
    key: 'entry-1',
    id: 1,
    title: 'Opening',
    content: 'Welcome everyone',
    start: berlin('2026-10-16 18:00'),
    end: berlin('2026-10-16 19:00'),
    editable: true,
    deletable: true,
    color: 'cyan',
    timed: true,
  },
  {
    kind: 'entry',
    key: 'entry-2',
    id: 2,
    title: 'Tournament',
    content: 'Bring your own mouse',
    start: berlin('2026-10-17 14:00'),
    end: berlin('2026-10-17 18:30'),
    editable: true,
    deletable: true,
    color: 'cyan',
    timed: true,
  },
  {
    kind: 'entry',
    key: 'entry-3',
    id: 3,
    title: 'Next LAN party',
    content: 'Save the date',
    start: berlin('2026-12-04 18:00'),
    end: berlin('2026-12-04 19:00'),
    editable: true,
    deletable: true,
    color: 'cyan',
    timed: true,
  },
]

const renderTimetable = (now = berlin('2026-10-16 12:00')) => {
  return renderComponent(FormTimetable, { props: { events, now } })
}

const getDayHeaders = () => {
  return Array.from(
    document.querySelectorAll('.v-calendar-daily_head-day'),
    (day) => day.textContent,
  )
}

// VCalendar leaves out the label of the first hour, so it is not cut off at the top
const getHourLabels = () => {
  return Array.from(
    document.querySelectorAll('.v-calendar-daily__interval'),
    (hour) => hour.textContent,
  )
}

const getCurrentTimeLines = () => {
  return Array.from(document.querySelectorAll('.v-current-time'))
}

describe('FormTimetable', () => {
  beforeEach(() => {
    const { settings } = useSettings()
    // a party day is stored as midnight UTC
    settings.value.config.lanPartyStart = new Date('2026-10-16T00:00:00Z')
    settings.value.config.lanPartyEnd = new Date('2026-10-18T00:00:00Z')
  })

  it.each([
    [Language.DE, ['Fr16', 'Sa17', 'So18']],
    [Language.EN, ['Fri16', 'Sat17', 'Sun18']],
  ])('should show the days of the LAN party in %s', (language, days) => {
    useSettings().settings.value.config.language = language

    renderTimetable()

    expect(getDayHeaders()).toEqual(days)
  })

  it.each([
    ['one day', '2026-10-16T00:00:00Z', 1],
    ['five days', '2026-10-20T00:00:00Z', 5],
  ])('should show every day of a party of %s', (_, end, count) => {
    useSettings().settings.value.config.lanPartyEnd = new Date(end)

    renderTimetable()

    expect(getDayHeaders()).toHaveLength(count)
  })

  // West of Greenwich, the device's zone would read midnight UTC as the day before.
  it('should start with the first party day whatever the zone of the device', () => {
    useSettings().settings.value.config.language = Language.EN
    vi.stubEnv('TZ', 'America/New_York')
    try {
      renderTimetable()

      expect(getDayHeaders()[0]).toBe('Fri16')
    } finally {
      vi.unstubAllEnvs()
    }
  })

  it('should tell that there are no events', () => {
    renderComponent(FormTimetable, { props: { events: [] } })

    expect(screen.getByTestId('timetable-calendar-empty')).toHaveTextContent(
      'pages.timetable.empty',
    )
  })

  it('should not tell that there are no events when there are some', () => {
    renderTimetable()

    expect(screen.queryByTestId('timetable-calendar-empty')).toBeNull()
  })

  it('should hold the place of the calendar until it renders in the browser', () => {
    renderComponent(FormTimetable, {
      props: { events },
      global: {
        stubs: {
          ClientOnly: defineComponent({
            setup:
              (_, { slots }) =>
              () =>
                slots.fallback?.(),
          }),
        },
      },
    })

    expect(screen.getByTestId('timetable-calendar-loading')).toBeInTheDocument()
  })

  it('should render the events of the shown days', () => {
    renderTimetable()

    expect(screen.getByText('Opening')).toBeInTheDocument()
    expect(screen.getByText('Tournament')).toBeInTheDocument()
    expect(screen.queryByText('Next LAN party')).not.toBeInTheDocument()
  })

  it.each([
    ['button-edit', 'edit'],
    ['button-delete', 'delete'],
  ])(
    'should pass on the event when clicking %s in its menu',
    async (testId, eventName) => {
      const view = renderTimetable()

      await userEvent.click(screen.getByText('Tournament'))
      await userEvent.click(await screen.findByTestId(testId))

      expect(view.emitted(eventName)).toEqual([
        [
          {
            kind: 'entry',
            key: 'entry-2',
            id: 2,
            title: 'Tournament',
            content: 'Bring your own mouse',
            start: events[1].start,
            end: events[1].end,
            timed: true,
          },
        ],
      ])
    },
  )

  it.each([[Language.DE], [Language.EN]])(
    'should show the hours from the earliest start to the latest end of the events in %s',
    (language) => {
      useSettings().settings.value.config.language = language

      renderTimetable()

      // from 14:00 of the tournament to 19:00 of the opening and the next LAN party, written like the times of the
      // entries
      expect(getHourLabels()).toEqual(['', '15:00', '16:00', '17:00', '18:00'])
    },
  )

  it('should show the whole day once an event runs past midnight', async () => {
    const view = renderTimetable()

    await view.rerender({
      events: [
        ...events,
        {
          ...events[0],
          id: 4,
          title: 'Night session',
          start: berlin('2026-10-16 22:00'),
          end: berlin('2026-10-17 03:00'),
        },
      ],
    })

    expect(getHourLabels()).toHaveLength(24)
    // before and after midnight
    expect(screen.getAllByText('Night session')).toHaveLength(2)
  })

  it('should show the entries in the zone of the party', () => {
    useSettings().settings.value.config.timeZone = 'America/New_York'

    renderTimetable()

    // 14:00 in Berlin is 08:00 in New York
    expect(screen.getByText(/08:00 - 12:30/)).toBeInTheDocument()
  })

  it('should mark the current time in every day', async () => {
    renderTimetable(berlin('2026-10-16 16:30'))

    // the calendar is only known after the first render
    await nextTick()
    const lines = getCurrentTimeLines()
    expect(lines).toHaveLength(3)
    lines.forEach((line, index) => {
      // two and a half hours of 48px below 14:00, the first shown hour
      expect(line).toHaveStyle({ top: '120px' })
      expect(line.classList.contains('first')).toBe(index === 0)
    })
  })

  it.each([
    ['before', berlin('2026-10-16 12:00')],
    ['after', berlin('2026-10-16 19:00')],
  ])('should not mark the current time %s the shown hours', async (_, now) => {
    renderTimetable(now)

    await nextTick()
    expect(getCurrentTimeLines()).toEqual([])
  })
})

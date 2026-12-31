// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, nextTick } from 'vue'
import { screen } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import renderComponent from '~~/tests/utils/renderComponent'
import useSettings from '~/composables/useSettings'
import { Language } from '~/types'
import type { TimetableEvent } from './formTimetable.props'
import FormTimetable from './FormTimetable.vue'

const events: TimetableEvent[] = [
  {
    id: 1,
    title: 'Opening',
    content: 'Welcome everyone',
    start: new Date(2026, 9, 16, 18, 0),
    end: new Date(2026, 9, 16, 19, 0),
    editable: true,
    deletable: true,
    color: 'cyan',
    timed: true,
  },
  {
    id: 2,
    title: 'Tournament',
    content: 'Bring your own mouse',
    start: new Date(2026, 9, 17, 14, 0),
    end: new Date(2026, 9, 17, 18, 30),
    editable: true,
    deletable: true,
    color: 'cyan',
    timed: true,
  },
  {
    id: 3,
    title: 'Next LAN party',
    content: 'Save the date',
    start: new Date(2026, 11, 4, 18, 0),
    end: new Date(2026, 11, 4, 19, 0),
    editable: true,
    deletable: true,
    color: 'cyan',
    timed: true,
  },
]

const renderTimetable = () => {
  return renderComponent(FormTimetable, { props: { events } })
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

  afterEach(() => {
    vi.useRealTimers()
  })

  it.each([
    [Language.DE, ['Fr16', 'Sa17', 'So18', 'Mo19']],
    [Language.EN, ['Fri16', 'Sat17', 'Sun18', 'Mon19']],
  ])(
    'should show four days from the start of the LAN party in %s',
    (language, days) => {
      useSettings().settings.value.config.language = language

      renderTimetable()

      expect(getDayHeaders()).toEqual(days)
    },
  )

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
            id: 2,
            title: 'Tournament',
            content: 'Bring your own mouse',
            start: events[1].start,
            end: events[1].end,
          },
        ],
      ])
    },
  )

  it('should show the hours from the earliest start to the latest end of the events', () => {
    useSettings().settings.value.config.language = Language.DE

    renderTimetable()

    // from 14:00 of the tournament to 19:00 of the opening and the next LAN party
    expect(getHourLabels()).toEqual([
      '',
      '15 Uhr',
      '16 Uhr',
      '17 Uhr',
      '18 Uhr',
    ])
  })

  it('should show the whole day once an event runs past midnight', async () => {
    const view = renderTimetable()

    await view.rerender({
      events: [
        ...events,
        {
          ...events[0],
          id: 4,
          title: 'Night session',
          start: new Date(2026, 9, 16, 22, 0),
          end: new Date(2026, 9, 17, 3, 0),
        },
      ],
    })

    expect(getHourLabels()).toHaveLength(24)
    // before and after midnight
    expect(screen.getAllByText('Night session')).toHaveLength(2)
  })

  it('should mark the current time in every day', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 9, 16, 16, 30))

    renderTimetable()

    // the calendar is only known after the first render
    await nextTick()
    const lines = getCurrentTimeLines()
    expect(lines).toHaveLength(4)
    lines.forEach((line, index) => {
      // two and a half hours of 48px below 14:00, the first shown hour
      expect(line).toHaveStyle({ top: '120px' })
      expect(line.classList.contains('first')).toBe(index === 0)
    })
  })

  it.each([
    ['before', new Date(2026, 9, 16, 12, 0)],
    ['after', new Date(2026, 9, 16, 19, 0)],
  ])('should not mark the current time %s the shown hours', async (_, now) => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(now)

    renderTimetable()

    await nextTick()
    expect(getCurrentTimeLines()).toEqual([])
  })
})

// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { computed } from 'vue'
import { screen } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import type {
  ListTimetablePayloadSchema,
  TimetableActivity,
} from '@repo/shared/src/api/gaming/timetable/listTimetable.schema'
import { renderAsyncComponent } from '~~/tests/utils/renderComponent'
import { flushPromises } from '@vue/test-utils'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import {
  publishLiveUpdate,
  setLiveUpdatesConnected,
} from '~~/tests/utils/liveUpdates'
import useTimetable from '~/composables/pages/gaming/useTimetable'
import pollInterval from '~/utils/pollInterval'
import TimetableNowNext from './TimetableNowNext.vue'

vi.mock('~/composables/pages/gaming/useTimetable', () => ({
  default: vi.fn(),
}))

const now = new Date('2026-10-16T14:00:00.000Z')

const entry = (
  id: number,
  title: string,
  start: string,
  end: string,
): TimetableActivity => ({ kind: 'entry', id, title, details: '', start, end })

// handed over out of order, as the api does not sort them
const entries = [
  entry(
    4,
    'Award ceremony',
    '2026-10-17T11:00:00.000Z',
    '2026-10-17T12:00:00.000Z',
  ),
  entry(
    3,
    'Quake Duel',
    '2026-10-16T18:00:00.000Z',
    '2026-10-16T19:00:00.000Z',
  ),
  entry(1, 'Opening', '2026-10-16T10:00:00.000Z', '2026-10-16T11:00:00.000Z'),
  entry(
    2,
    'CS2 Tournament',
    '2026-10-16T13:00:00.000Z',
    '2026-10-16T16:00:00.000Z',
  ),
]

const mockTimetable = (list: ListTimetablePayloadSchema | null = entries) => {
  const $timetable = {
    apiList: vi.fn().mockResolvedValue(list),
    apiListReminders: vi.fn(),
    apiCreate: vi.fn(),
    apiUpdate: vi.fn(),
    apiDelete: vi.fn(),
    isAllowedToAdd: computed(() => true),
    isAllowedToUpdate: computed(() => true),
    isAllowedToDelete: computed(() => true),
    isAllowedToRemind: computed(() => false),
    isAllowedToRemindTournament: computed(() => false),
    reminders: ref(new Set<number>()),
    tournamentReminders: ref(new Set<number>()),
    loadReminders: vi.fn(),
    toggleReminder: vi.fn(),
    toggleTournamentReminder: vi.fn(),
  }
  vi.mocked(useTimetable).mockReturnValue($timetable)
  return $timetable
}

const renderNowNext = (
  props: InstanceType<typeof TimetableNowNext>['$props'] = {},
) => {
  return renderAsyncComponent(TimetableNowNext, { props })
}

const shownTitles = () => {
  return screen
    .getAllByTestId('timetable-agenda-entry')
    .map(
      (entryElement) =>
        entryElement.querySelector('.agenda-entry__title')?.textContent,
    )
}

describe('TimetableNowNext', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now, toFake: ['Date'] })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('should show what runs now and what comes next, without the past', async () => {
    mockTimetable()

    await renderNowNext()

    expect(shownTitles()).toEqual([
      'CS2 Tournament',
      'Quake Duel',
      'Award ceremony',
    ])
    expect(
      screen.getByText('pages.timetable.legend.running'),
    ).toBeInTheDocument()
  })

  it('should show a tournament as now during its check-in, before its start', async () => {
    mockTimetable([
      ...entries,
      {
        kind: 'tournament',
        tournamentId: 7,
        title: 'Rocket League Cup',
        start: '2026-10-16T15:00:00.000Z',
        checkInOpen: true,
        progress: 'notStarted',
        gameName: 'Rocket League',
      },
    ])

    await renderNowNext()

    expect(shownTitles()).toEqual([
      'CS2 Tournament',
      'Rocket League Cup',
      'Quake Duel',
    ])
    expect(screen.getAllByTestId('timetable-agenda-check-in')).toHaveLength(1)
  })

  it('should reload the events on a live update of the tournaments', async () => {
    const $timetable = mockTimetable()
    await renderNowNext()

    publishLiveUpdate(LiveUpdateTopic.TOURNAMENTS)
    await flushPromises()

    expect($timetable.apiList).toHaveBeenCalledTimes(2)
  })

  it('should only show as many events as maxEntries', async () => {
    mockTimetable()

    await renderNowNext({ maxEntries: 2 })

    expect(shownTitles()).toEqual(['CS2 Tournament', 'Quake Duel'])
  })

  it('should name the weekday only of events on another day', async () => {
    mockTimetable()

    await renderNowNext()

    const times = screen.getAllByTestId('timetable-agenda-time')
    expect(times[1]).not.toHaveTextContent('weekDayShort')
    expect(times[2]).toHaveTextContent('weekDayShort')
  })

  it('should offer no edit or delete buttons, even with the permissions', async () => {
    mockTimetable()

    await renderNowNext()

    expect(screen.queryByTestId('button-edit')).not.toBeInTheDocument()
    expect(screen.queryByTestId('button-delete')).not.toBeInTheDocument()
  })

  it.each([[[entries[2]]], [[]]])(
    'should say that nothing is running or next for the list %j',
    async (list) => {
      mockTimetable(list)

      await renderNowNext()

      expect(screen.getByTestId('timetable-nothing-next')).toHaveTextContent(
        'pages.timetable.nothingNext',
      )
    },
  )

  it('should say so instead when the list could not be loaded', async () => {
    mockTimetable(null)

    await renderNowNext()

    expect(screen.getByTestId('load-failed')).toHaveTextContent(
      'fetch.loadFailed',
    )
    expect(
      screen.queryByTestId('timetable-nothing-next'),
    ).not.toBeInTheDocument()
  })

  it('should load the list again on a retry', async () => {
    const $timetable = mockTimetable(null)
    await renderNowNext()
    $timetable.apiList.mockResolvedValue(entries)

    await userEvent.click(screen.getByTestId('load-failed-retry'))
    await flushPromises()

    expect($timetable.apiList).toHaveBeenCalledTimes(2)
    expect(shownTitles()).toEqual([
      'CS2 Tournament',
      'Quake Duel',
      'Award ceremony',
    ])
  })

  it('should keep the events when reloading them fails', async () => {
    const $timetable = mockTimetable()
    await renderNowNext()
    $timetable.apiList.mockResolvedValue(null)

    publishLiveUpdate(LiveUpdateTopic.TIMETABLE)
    await flushPromises()

    expect($timetable.apiList).toHaveBeenCalledTimes(2)
    expect(shownTitles()).toHaveLength(3)
    expect(screen.queryByTestId('load-failed')).not.toBeInTheDocument()
  })

  it('should head the section with a link to the timetable', async () => {
    mockTimetable()

    await renderNowNext({ showMoreLink: '/gaming/timetable' })

    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent(
      'pages.timetable.nowNext',
    )
  })

  it('should reload the events every poll interval while the live updates are down', async () => {
    vi.useFakeTimers({ now, toFake: ['Date', 'setTimeout', 'clearTimeout'] })
    const $timetable = mockTimetable()
    await renderNowNext()

    await vi.advanceTimersByTimeAsync(pollInterval)

    expect($timetable.apiList).toHaveBeenCalledTimes(2)
  })

  it('should move an event from next to now once it starts, without a reload', async () => {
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
    await renderNowNext()

    // the CS2 Tournament ended at 16:00, the Quake Duel starts at 18:00
    vi.setSystemTime(new Date('2026-10-16T18:00:00.000Z'))
    await vi.advanceTimersByTimeAsync(pollInterval)

    expect(shownTitles()).toEqual(['Quake Duel', 'Award ceremony'])
    expect($timetable.apiList).toHaveBeenCalledOnce()
  })

  it('should reload the events on a live update', async () => {
    vi.useFakeTimers({ now, toFake: ['Date'] })
    const $timetable = mockTimetable()
    await renderNowNext()

    publishLiveUpdate(LiveUpdateTopic.TIMETABLE)
    await flushPromises()

    expect($timetable.apiList).toHaveBeenCalledTimes(2)
  })
})

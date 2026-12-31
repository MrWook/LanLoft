// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { computed, ref } from 'vue'
import { screen } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { flushPromises } from '@vue/test-utils'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import type { AttendeeEntry } from '@repo/shared/src/api/general/attendees/listAttendees.schema'
import { renderAsyncComponent } from '~~/tests/utils/renderComponent'
import { publishLiveUpdate } from '~~/tests/utils/liveUpdates'
import useAttendees from '~/composables/pages/general/useAttendees'
import usePresence from '~/composables/usePresence'
import Attendees from './attendees.vue'
import { pageTitle } from '~~/tests/utils/pageTitle'

vi.mock('~/composables/pages/general/useAttendees', () => ({
  default: vi.fn(),
}))

vi.mock('~/composables/usePresence')

const entry = (id: number, displayName: string): AttendeeEntry => ({
  id,
  displayName,
  username: displayName,
  clanTag: null,
  steam: null,
  discord: null,
  battleNet: null,
  epic: null,
  seat: null,
  playing: [],
  tournaments: [],
})

const mockAttendees = (list: AttendeeEntry[]) => {
  const attendees = ref(list)
  const search = ref('')
  const isLoadFailed = ref(false)
  const $attendees = {
    isAllowedToList: computed(() => true),
    apiList: vi.fn(),
    load: vi.fn().mockResolvedValue(undefined),
    attendees,
    isLoaded: ref(true),
    isLoadFailed: computed(() => isLoadFailed.value),
    search,
    filtered: computed(() =>
      attendees.value.filter(({ displayName }) =>
        displayName.includes(search.value),
      ),
    ),
  }
  vi.mocked(useAttendees).mockReturnValue($attendees)
  return {
    ...$attendees,
    setLoadFailed: (value: boolean) => (isLoadFailed.value = value),
  }
}

describe('attendees page', () => {
  beforeEach(() => {
    vi.mocked(useAttendees).mockReset()
    vi.mocked(usePresence).mockReturnValue({
      presenceOf: () => undefined,
      onlineIds: computed(() => new Set<number>()),
    })
  })

  it('should set the page title', async () => {
    mockAttendees([])

    await renderAsyncComponent(Attendees)

    expect(pageTitle()).toBe('menu.general.attendees')
  })

  it('should show the dot of the presence of every attendee', async () => {
    mockAttendees([entry(1, 'anna'), entry(2, 'bernd')])
    vi.mocked(usePresence).mockReturnValue({
      presenceOf: (userId) => ({
        userId,
        state: userId === 1 ? 'online' : 'away',
        doNotDisturb: false,
      }),
      onlineIds: computed(() => new Set<number>()),
    })

    await renderAsyncComponent(Attendees)

    const dots = screen.getAllByTestId('presence-dot')
    expect(dots).toHaveLength(2)
    expect(dots[0]).toHaveClass('presence-dot--online')
    expect(dots[1]).toHaveClass('presence-dot--away')
  })

  it('should show a card per attendee', async () => {
    mockAttendees([entry(1, 'anna'), entry(2, 'bernd')])

    await renderAsyncComponent(Attendees)

    expect(screen.getAllByTestId('attendee-card')).toHaveLength(2)
  })

  it('should not tell that nobody is there before the list loaded', async () => {
    const $attendees = mockAttendees([])
    $attendees.isLoaded.value = false

    await renderAsyncComponent(Attendees)

    expect(
      screen.queryByText('pages.attendees.noAttendees'),
    ).not.toBeInTheDocument()
    expect(screen.getByTestId('attendees-loading')).toBeInTheDocument()
  })

  it('should say that the first load failed and load again on retry', async () => {
    const $attendees = mockAttendees([])
    $attendees.isLoaded.value = false
    $attendees.setLoadFailed(true)

    await renderAsyncComponent(Attendees)

    expect(screen.getByTestId('load-failed')).toHaveTextContent(
      'fetch.loadFailed',
    )
    expect(screen.queryByTestId('attendees-loading')).not.toBeInTheDocument()
    $attendees.load.mockClear()
    await userEvent.click(screen.getByTestId('load-failed-retry'))
    await flushPromises()
    expect($attendees.load).toHaveBeenCalledOnce()
  })

  it('should tell that nobody is there', async () => {
    mockAttendees([])

    await renderAsyncComponent(Attendees)

    expect(screen.getByText('pages.attendees.noAttendees')).toBeInTheDocument()
    expect(screen.queryByTestId('attendees-loading')).not.toBeInTheDocument()
  })

  it('should narrow the cards down with the search', async () => {
    mockAttendees([entry(1, 'anna'), entry(2, 'bernd')])
    await renderAsyncComponent(Attendees)

    await userEvent.type(
      screen.getByLabelText('pages.attendees.search'),
      'bernd',
    )

    expect(screen.getAllByTestId('attendee-card')).toHaveLength(1)
    expect(screen.getByText('bernd')).toBeInTheDocument()
  })

  it('should tell that nobody matches the search, not that nobody is there', async () => {
    mockAttendees([entry(1, 'anna'), entry(2, 'bernd')])
    await renderAsyncComponent(Attendees)

    await userEvent.type(
      screen.getByLabelText('pages.attendees.search'),
      'carla',
    )

    expect(screen.queryAllByTestId('attendee-card')).toHaveLength(0)
    expect(screen.getByText('pages.attendees.noMatch')).toBeInTheDocument()
    expect(
      screen.queryByText('pages.attendees.noAttendees'),
    ).not.toBeInTheDocument()
  })

  it.each([
    LiveUpdateTopic.ATTENDEES,
    LiveUpdateTopic.PLAYING,
    LiveUpdateTopic.SEATING,
    LiveUpdateTopic.TOURNAMENTS,
  ])('should reload on a change of %s', async (topic) => {
    const $attendees = mockAttendees([entry(1, 'anna')])
    await renderAsyncComponent(Attendees)
    $attendees.load.mockClear()

    publishLiveUpdate(topic)
    await flushPromises()

    expect($attendees.load).toHaveBeenCalledOnce()
  })

  it('should reload once on a change that names several of its topics', async () => {
    const $attendees = mockAttendees([entry(1, 'anna')])
    await renderAsyncComponent(Attendees)
    $attendees.load.mockClear()

    publishLiveUpdate(LiveUpdateTopic.SEATING, LiveUpdateTopic.ATTENDEES)
    await flushPromises()

    expect($attendees.load).toHaveBeenCalledOnce()
  })
})

describe('attendees page highlight', () => {
  it('should mark the attendee of the highlight query', async () => {
    mockAttendees([entry(1, 'anna'), entry(2, 'bernd')])
    useRoute().query.highlight = '2'
    const scrollIntoView = vi.spyOn(Element.prototype, 'scrollIntoView')

    await renderAsyncComponent(Attendees)
    await flushPromises()

    const cards = screen.getAllByTestId('attendee-card')
    expect(cards[1]).toHaveAttribute('data-highlight-id', '2')
    expect(cards[1]).toHaveClass('is-highlighted')
    expect(cards[0]).not.toHaveClass('is-highlighted')
    expect(scrollIntoView).toHaveBeenCalledWith({
      block: 'center',
    })
  })

  it('should clear the search when a highlight arrives', async () => {
    mockAttendees([entry(1, 'anna'), entry(2, 'bernd')])
    await renderAsyncComponent(Attendees)
    await userEvent.type(
      screen.getByLabelText('pages.attendees.search'),
      'bernd',
    )
    expect(screen.queryByText('anna')).not.toBeInTheDocument()

    useRoute().query.highlight = '1'
    await flushPromises()

    const cards = screen.getAllByTestId('attendee-card')
    expect(cards).toHaveLength(2)
    expect(cards[0]).toHaveClass('is-highlighted')
  })
})

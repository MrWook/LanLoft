// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor, within } from '@testing-library/vue'
import { flushPromises } from '@vue/test-utils'
import userEvent from '@testing-library/user-event'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import type { PartyRecap } from '@repo/shared/src/api/general/parties/partyRecap.schema'
import renderComponent from '~~/tests/utils/renderComponent'
import {
  publishLiveUpdate,
  setLiveUpdatesConnected,
} from '~~/tests/utils/liveUpdates'
import useApiCall from '~/composables/utils/useApiCall'
import RecapPage from './index.vue'
import { pageTitle } from '~~/tests/utils/pageTitle'

vi.mock('~/composables/utils/useApiCall')

const recap: PartyRecap = {
  version: 1,
  topGames: [{ name: 'Trackmania', players: 7 }],
  tournaments: [],
  polls: [],
  orders: { count: 0, topItems: [] },
  attendees: { registered: 12, checkedIn: null },
}

const mockApi = (parties: unknown[]) => {
  vi.mocked(useApiCall).mockImplementation(async (url: string) =>
    url === '/general/parties/live' ? { recap } : { parties },
  )
}

describe('recap page', () => {
  beforeEach(() => {
    vi.mocked(useApiCall).mockReset()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('should set the page title', () => {
    mockApi([])
    renderComponent(RecapPage)

    expect(pageTitle()).toBe('menu.party.recap')
  })

  it('should show the running party so far', async () => {
    mockApi([])
    renderComponent(RecapPage)

    const live = await screen.findByTestId('recap-live')
    expect(within(live).getByTestId('recap-game')).toHaveTextContent(
      'Trackmania',
    )
  })

  it('should link each past party of the Hall of Fame to /general/recap/<id>', async () => {
    mockApi([
      {
        id: 7,
        name: 'LanLoft 2025',
        start: '2025-11-21T00:00:00.000Z',
        end: '2025-11-23T00:00:00.000Z',
        attendees: 42,
        tournaments: 3,
      },
      {
        id: 3,
        name: 'LanLoft 2024',
        start: '2024-11-22T00:00:00.000Z',
        end: '2024-11-24T00:00:00.000Z',
        attendees: 1,
        tournaments: 0,
      },
    ])
    renderComponent(RecapPage)

    const links = await screen.findAllByTestId('hall-of-fame-party')
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      '/general/recap/7',
      '/general/recap/3',
    ])
    expect(links[0]).toHaveTextContent('LanLoft 2025')
    // The days are shown in UTC, so the stored midnight is not a day earlier in any zone.
    expect(links[0]).toHaveTextContent('21.11.2025')
    expect(links[0]).toHaveTextContent('23.11.2025')
  })

  it('should show the attendees and the tournaments on a card of the Hall of Fame', async () => {
    mockApi([
      {
        id: 7,
        name: 'LanLoft 2025',
        start: '2025-11-21T00:00:00.000Z',
        end: '2025-11-23T00:00:00.000Z',
        attendees: 42,
        tournaments: 3,
      },
    ])
    // The default $t returns the key alone, so this one adds the count to tell the two numbers apart.
    renderComponent(RecapPage, {
      global: {
        mocks: {
          $t: (key: string, named?: Record<string, unknown>) =>
            named ? `${key} ${String(named.count)}` : key,
        },
      },
    })

    const numbers = await screen.findByTestId('hall-of-fame-numbers')
    expect(numbers).toHaveTextContent('pages.recap.attendeeCount 42')
    expect(numbers).toHaveTextContent('pages.recap.tournamentCount 3')
  })

  // The live recap is long, so on a phone the Hall of Fame would sit far below it.
  it('should show the Hall of Fame above the running party', async () => {
    mockApi([
      {
        id: 7,
        name: 'LanLoft 2025',
        start: '2025-11-21T00:00:00.000Z',
        end: '2025-11-23T00:00:00.000Z',
        attendees: 42,
        tournaments: 3,
      },
    ])
    renderComponent(RecapPage)

    const live = await screen.findByTestId('recap-live')
    const party = await screen.findByTestId('hall-of-fame-party')
    expect(
      party.compareDocumentPosition(live) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
  })

  it('should word the running party as running', async () => {
    mockApi([])
    renderComponent(RecapPage)

    const live = await screen.findByTestId('recap-live')
    expect(live).toHaveTextContent('pages.recap.topGamesLive')
    expect(live).toHaveTextContent('pages.recap.noPollsLive')
  })

  it('should show an empty state without past parties', async () => {
    mockApi([])
    renderComponent(RecapPage)

    expect(await screen.findByTestId('hall-of-fame-empty')).toBeInTheDocument()
    await waitFor(() => {
      expect(screen.queryByTestId('hall-of-fame-party')).not.toBeInTheDocument()
    })
  })

  it('should show the Hall of Fame when the running party failed to load', async () => {
    vi.mocked(useApiCall).mockImplementation(async (url: string) =>
      url === '/general/parties/live'
        ? null
        : {
            parties: [
              {
                id: 7,
                name: 'LanLoft 2025',
                start: '2025-11-21T00:00:00.000Z',
                end: '2025-11-23T00:00:00.000Z',
                attendees: 42,
                tournaments: 3,
              },
            ],
          },
    )
    renderComponent(RecapPage)

    expect(await screen.findByTestId('hall-of-fame-party')).toHaveTextContent(
      'LanLoft 2025',
    )
    expect(screen.queryByTestId('recap-live')).not.toBeInTheDocument()
  })

  it('should reload once for the live updates of a moment', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    mockApi([])
    renderComponent(RecapPage)
    setLiveUpdatesConnected(true)
    await flushPromises()
    vi.mocked(useApiCall).mockClear()

    // The archive publishes every topic of the recap at once.
    publishLiveUpdate(LiveUpdateTopic.PLAYING)
    publishLiveUpdate(LiveUpdateTopic.TOURNAMENTS)
    publishLiveUpdate(LiveUpdateTopic.POLLS)
    publishLiveUpdate(LiveUpdateTopic.ORDERS)
    publishLiveUpdate(LiveUpdateTopic.ATTENDEES)
    publishLiveUpdate(LiveUpdateTopic.FEEDBACK)
    publishLiveUpdate(LiveUpdateTopic.SPONSORS)
    publishLiveUpdate(LiveUpdateTopic.DOWNLOADS)
    await vi.advanceTimersByTimeAsync(1000)
    expect(useApiCall).not.toHaveBeenCalled()

    await vi.advanceTimersByTimeAsync(1000)
    expect(vi.mocked(useApiCall).mock.calls.map(([url]) => url)).toEqual([
      '/general/parties/live',
      '/general/parties',
    ])
  })

  it('should reload when a feedback with ratings arrives', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    mockApi([])
    renderComponent(RecapPage)
    setLiveUpdatesConnected(true)
    await flushPromises()
    vi.mocked(useApiCall).mockClear()

    publishLiveUpdate(LiveUpdateTopic.FEEDBACK)
    await vi.advanceTimersByTimeAsync(2000)

    expect(vi.mocked(useApiCall).mock.calls.map(([url]) => url)).toContain(
      '/general/parties/live',
    )
  })

  it.each([LiveUpdateTopic.SPONSORS, LiveUpdateTopic.DOWNLOADS])(
    'should reload when the %s change',
    async (topic) => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
      mockApi([])
      renderComponent(RecapPage)
      setLiveUpdatesConnected(true)
      await flushPromises()
      vi.mocked(useApiCall).mockClear()

      publishLiveUpdate(topic)
      await vi.advanceTimersByTimeAsync(2000)

      expect(vi.mocked(useApiCall).mock.calls.map(([url]) => url)).toContain(
        '/general/parties/live',
      )
    },
  )

  it('should not claim an empty Hall of Fame while the list loads', async () => {
    let answerList: ((payload: unknown) => void) | undefined
    vi.mocked(useApiCall).mockImplementation(async (url: string) => {
      if (url === '/general/parties/live') {
        return { recap }
      }
      return await new Promise((resolve) => {
        answerList = resolve
      })
    })
    renderComponent(RecapPage)

    expect(await screen.findByTestId('hall-of-fame-loading')).toBeVisible()
    expect(screen.queryByTestId('hall-of-fame-empty')).not.toBeInTheDocument()

    answerList?.({ parties: [] })

    expect(await screen.findByTestId('hall-of-fame-empty')).toBeInTheDocument()
    expect(screen.queryByTestId('hall-of-fame-loading')).not.toBeInTheDocument()
  })

  it('should not claim an empty Hall of Fame when the list failed to load', async () => {
    vi.mocked(useApiCall).mockImplementation(async (url: string) =>
      url === '/general/parties/live' ? { recap } : null,
    )
    renderComponent(RecapPage)
    await screen.findByTestId('recap-live')

    expect(await screen.findByTestId('load-failed')).toBeInTheDocument()
    expect(screen.queryByTestId('hall-of-fame-loading')).not.toBeInTheDocument()
    expect(screen.queryByTestId('hall-of-fame-empty')).not.toBeInTheDocument()

    mockApi([])
    await userEvent.click(screen.getByTestId('load-failed-retry'))

    expect(await screen.findByTestId('hall-of-fame-empty')).toBeInTheDocument()
    expect(screen.queryByTestId('load-failed')).not.toBeInTheDocument()
  })
})

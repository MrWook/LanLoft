// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor, within } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import type { GameSearchEntry } from '@repo/shared/src/api/gaming/gameSearch/gameSearchList.schema'
import { GameSearchStatus } from '@repo/shared/src/api/gaming/gameSearch/gameSearchTypes'
import type { GameSearchAction } from '~/utils/gameSearchActions'
import renderComponent from '~~/tests/utils/renderComponent'
import useSettings from '~/composables/useSettings'
import useUser from '~/composables/useUser'
import GameSearchCard from './GameSearchCard.vue'

const search: GameSearchEntry = {
  id: 5,
  gameName: 'Counter-Strike 2',
  gameEtiId: 'cs2',
  note: 'Wingman on Inferno',
  maxPlayers: 3,
  status: GameSearchStatus.OPEN,
  creatorUserId: 1,
  // 13:40 in the time zone of the LAN party, Europe/Berlin unless a spec sets another
  createdAt: '2019-11-22T12:40:00.000Z',
  statusChangedAt: '2019-11-22T12:40:00.000Z',
  players: [
    { id: 1, displayName: 'anna' },
    { id: 2, displayName: 'ben' },
  ],
}

const renderCard = (
  values: Partial<GameSearchEntry> = {},
  actions: GameSearchAction[] = [],
) => {
  return renderComponent(GameSearchCard, {
    props: { search: { ...search, ...values }, actions },
    global: {
      mocks: {
        // with the parameters, so the specs see what the card puts into the texts
        $t: (key: string, params?: Record<string, unknown>) =>
          params ? `${key} ${JSON.stringify(params)}` : key,
      },
    },
  })
}

describe('GameSearchCard', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('should show the game and the note', () => {
    renderCard()

    expect(screen.getByTestId('game-search-card')).toBeInTheDocument()
    expect(screen.getByText('Counter-Strike 2')).toBeInTheDocument()
    expect(screen.getByTestId('game-search-note')).toHaveTextContent(
      'Wingman on Inferno',
    )
  })

  it('should leave out the note of a search without one', () => {
    renderCard({ note: '' })

    expect(screen.queryByTestId('game-search-note')).not.toBeInTheDocument()
  })

  it.each([GameSearchStatus.OPEN, GameSearchStatus.RUNNING])(
    'should show the status %s',
    (status) => {
      renderCard({ status })

      expect(screen.getByTestId('game-search-status')).toHaveTextContent(
        `pages.gameSearch.status.${status}`,
      )
    },
  )

  it('should show the players of the search and how many fit', () => {
    renderCard()

    expect(screen.getByTestId('game-search-players-count')).toHaveTextContent(
      'pages.gameSearch.players {"count":2,"max":3}',
    )
  })

  it('should list the players in the order they joined and mark the creator', () => {
    renderCard({
      players: [
        { id: 1, displayName: 'anna' },
        { id: 7, displayName: 'carl' },
        { id: 2, displayName: 'ben' },
      ],
      maxPlayers: 4,
    })

    const players = screen.getAllByTestId('game-search-player')
    expect(players.map((player) => player.textContent)).toEqual([
      expect.stringContaining('anna'),
      expect.stringContaining('carl'),
      expect.stringContaining('ben'),
    ])
    const marked = screen.getAllByTestId('game-search-creator')
    expect(marked).toHaveLength(1)
    expect(players[0]).toContainElement(marked[0])
    expect(marked[0]).toHaveTextContent('pages.gameSearch.creator')
  })

  it('should show when the search was posted', () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2019-11-22T20:00:00.000Z'))
    renderCard()

    expect(screen.getByTestId('game-search-since')).toHaveTextContent(
      'pages.gameSearch.since {"time":"13:40"}',
    )
  })

  it('should show the time in the time zone of the LAN party', () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2019-11-22T20:00:00.000Z'))
    useSettings().settings.value.config.timeZone = 'America/New_York'

    renderCard()

    expect(screen.getByTestId('game-search-since')).toHaveTextContent(
      'pages.gameSearch.since {"time":"07:40"}',
    )
  })

  // a search left open since yesterday must not look like one of tonight
  it('should name the day of a search posted before today', () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2019-11-23T10:00:00.000Z'))

    renderCard()

    expect(screen.getByTestId('game-search-since')).toHaveTextContent(
      'pages.gameSearch.since {"time":"weekDayShort 2019-11-22T12:40:00.000Z 13:40"}',
    )
  })

  describe('the own search', () => {
    it('should mark the card and the name of a viewer who plays in it', () => {
      useUser().user.value.userId = 2

      renderCard()

      expect(screen.getByTestId('game-search-card')).toHaveClass(
        'game-search-card--own',
      )
      const you = screen.getByTestId('game-search-you')
      expect(you).toHaveTextContent('pages.gameSearch.you')
      expect(screen.getAllByTestId('game-search-player')[1]).toContainElement(
        you,
      )
    })

    it('should not mark the search of others', () => {
      useUser().user.value.userId = 9

      renderCard()

      expect(screen.getByTestId('game-search-card')).not.toHaveClass(
        'game-search-card--own',
      )
      expect(screen.queryByTestId('game-search-you')).not.toBeInTheDocument()
    })
  })

  describe('full', () => {
    it('should be shown on an open search without a free slot', () => {
      renderCard({ maxPlayers: 2 })

      expect(screen.getByTestId('game-search-full')).toHaveTextContent(
        'pages.gameSearch.full',
      )
    })

    it('should not be shown while a slot is free', () => {
      renderCard()

      expect(screen.queryByTestId('game-search-full')).not.toBeInTheDocument()
    })

    it('should not be shown on a running search', () => {
      renderCard({ maxPlayers: 2, status: GameSearchStatus.RUNNING })

      expect(screen.queryByTestId('game-search-full')).not.toBeInTheDocument()
    })
  })

  describe('game', () => {
    it('should show the box art of the game', async () => {
      // VImg only starts loading once it is scrolled into view
      vi.stubGlobal(
        'IntersectionObserver',
        class {
          unobserve = vi.fn()
          disconnect = vi.fn()
          takeRecords = vi.fn(() => [])
          constructor(
            private callback: (
              entries: Partial<IntersectionObserverEntry>[],
            ) => void,
          ) {}
          observe(target: Element) {
            this.callback([{ isIntersecting: true, target }])
          }
        },
      )
      renderCard()

      const cover = screen.getByTestId('game-search-cover')
      await waitFor(() => {
        expect(cover.querySelector('img')).toHaveAttribute(
          'src',
          'http://localhost:3000/public/images/eti/cs2.webp',
        )
      })
    })

    it('should show no box art for a game that eti does not know', () => {
      renderCard({ gameEtiId: null })

      expect(screen.getByText('Counter-Strike 2')).toBeInTheDocument()
      expect(screen.queryByTestId('game-search-cover')).not.toBeInTheDocument()
    })
  })

  describe('actions', () => {
    it('should show no button without an action', () => {
      renderCard()

      expect(screen.queryAllByRole('button')).toEqual([])
    })

    it('should show one button per action', () => {
      renderCard({}, ['start', 'cancel', 'remove'])

      expect(screen.getAllByRole('button')).toHaveLength(3)
      ;(['start', 'cancel', 'remove'] as const).forEach((action) => {
        expect(screen.getByTestId(`game-search-${action}`)).toHaveTextContent(
          `pages.gameSearch.actions.${action}`,
        )
      })
      expect(screen.queryByTestId('game-search-join')).not.toBeInTheDocument()
    })

    it('should emit the action of the button that was pressed', async () => {
      const view = renderCard({}, ['join'])

      await userEvent.click(
        within(screen.getByTestId('game-search-card')).getByTestId(
          'game-search-join',
        ),
      )

      expect(view.emitted('action')).toEqual([['join']])
    })
  })

  describe('servers', () => {
    it('should show every server it is given with a button that copies its address', () => {
      renderComponent(GameSearchCard, {
        props: {
          search,
          actions: [],
          servers: ['10.0.0.5:27015', '10.0.0.6:27016'],
        },
      })

      const lines = screen.getAllByTestId('game-search-server')
      expect(lines).toHaveLength(2)
      expect(lines[0]).toHaveTextContent('10.0.0.5:27015')
      expect(
        within(lines[1]).getByTestId('copy-to-clipboard'),
      ).toBeInTheDocument()
    })

    it('should show no server line without servers', () => {
      renderCard()

      expect(screen.queryByTestId('game-search-server')).not.toBeInTheDocument()
    })
  })
})

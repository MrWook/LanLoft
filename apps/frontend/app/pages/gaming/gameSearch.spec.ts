// @vitest-environment jsdom

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { screen, within } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { flushPromises } from '@vue/test-utils'
import type { GameSearchEntry } from '@repo/shared/src/api/gaming/gameSearch/gameSearchList.schema'
import { GameSearchStatus } from '@repo/shared/src/api/gaming/gameSearch/gameSearchTypes'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import useUser from '~/composables/useUser'
import grantPermissions from '~~/tests/utils/grantPermissions'
import { publishLiveUpdate } from '~~/tests/utils/liveUpdates'
import { renderAsyncComponent } from '~~/tests/utils/renderComponent'
import GameSearch from './gameSearch.vue'
import { pageTitle } from '~~/tests/utils/pageTitle'

const { apiList, apiAction } = vi.hoisted(() => ({
  apiList: vi.fn(),
  apiAction: vi.fn(),
}))
// The requests are mocked, the permissions follow the logged in user like in the app
// the cards' servers are no part of these specs
vi.mock('~/composables/pages/gaming/useGameServers', () => ({
  default: () => ({ apiList: vi.fn().mockResolvedValue([]) }),
}))
vi.mock('~/composables/pages/gaming/useGameSearch', async (importOriginal) => {
  const { default: useGameSearch } =
    await importOriginal<
      typeof import('~/composables/pages/gaming/useGameSearch')
    >()
  return {
    default: () => ({ ...useGameSearch(), apiList, apiAction }),
  }
})

const creator = { id: 1, displayName: 'anna' }
const player = { id: 2, displayName: 'ben' }

const createSearch = (
  id: number,
  gameName: string,
  overrides: Partial<GameSearchEntry> = {},
): GameSearchEntry => ({
  id,
  gameName,
  gameEtiId: null,
  note: '',
  maxPlayers: 4,
  status: GameSearchStatus.OPEN,
  creatorUserId: creator.id,
  createdAt: '2019-11-22T13:40:00.000Z',
  statusChangedAt: '2019-11-22T13:40:00.000Z',
  players: [creator],
  ...overrides,
})

// The order of the route: the open ones first, then the running ones, the newest first
const searches = [
  createSearch(3, 'Rocket League'),
  createSearch(2, 'Counter-Strike 2'),
  createSearch(4, 'Factorio', { status: GameSearchStatus.RUNNING }),
]

// Shows that the page mounts the dialog, closed as well, and opens it, and lets a test emit its event
const DialogGameSearch = defineComponent({
  props: {
    modelValue: { type: Boolean, default: false },
  },
  emits: ['created'],
  setup:
    (props, { emit }) =>
    () =>
      h(
        'div',
        { 'data-testid': 'dialog-game-search-mounted' },
        props.modelValue
          ? [
              h('div', { 'data-testid': 'dialog-game-search' }, [
                h(
                  'button',
                  {
                    onClick: () => {
                      emit('created')
                    },
                  },
                  'dialog created',
                ),
              ]),
            ]
          : [],
      ),
})

const renderPage = () =>
  renderAsyncComponent(GameSearch, { global: { stubs: { DialogGameSearch } } })

const gameNames = () =>
  screen
    .queryAllByTestId('game-search-card')
    .map((card) =>
      within(card).getByTestId('widget-header-text').textContent.trim(),
    )

describe('game search page', () => {
  beforeEach(() => {
    apiList.mockReset().mockResolvedValue(searches)
    apiAction.mockReset().mockResolvedValue({})
  })

  it('should set the page title', async () => {
    await renderPage()

    expect(pageTitle()).toBe('menu.gaming.gameSearch')
  })

  it('should show the header of the page', async () => {
    await renderPage()

    expect(screen.getByTestId('page-header-title')).toHaveTextContent(
      'menu.gaming.gameSearch',
    )
  })

  describe('with searches', () => {
    it('should show a card per search in the order the route sent them', async () => {
      await renderPage()

      expect(gameNames()).toEqual([
        'Rocket League',
        'Counter-Strike 2',
        'Factorio',
      ])
      expect(screen.queryByTestId('game-search-empty')).not.toBeInTheDocument()
    })

    it('should not sort them again', async () => {
      apiList.mockResolvedValue([searches[2], searches[0], searches[1]])

      await renderPage()

      expect(gameNames()).toEqual([
        'Factorio',
        'Rocket League',
        'Counter-Strike 2',
      ])
    })
  })

  describe('without searches', () => {
    it('should show a hint', async () => {
      apiList.mockResolvedValue([])

      await renderPage()

      expect(screen.getByTestId('game-search-empty')).toHaveTextContent(
        'pages.gameSearch.empty',
      )
      expect(screen.queryAllByTestId('game-search-card')).toEqual([])
    })

    it('should say so instead of the hint when the list could not be loaded', async () => {
      apiList.mockResolvedValue(null)

      await renderPage()

      expect(screen.getByTestId('load-failed')).toHaveTextContent(
        'fetch.loadFailed',
      )
      expect(screen.queryByTestId('game-search-empty')).not.toBeInTheDocument()
    })

    it('should load the list again on a retry', async () => {
      apiList.mockResolvedValue(null)
      await renderPage()
      apiList.mockResolvedValue(searches)

      await userEvent.click(screen.getByTestId('load-failed-retry'))
      await flushPromises()

      expect(apiList).toHaveBeenCalledTimes(2)
      expect(gameNames()).toHaveLength(3)
      expect(screen.queryByTestId('load-failed')).not.toBeInTheDocument()
    })
  })

  describe('posting a search', () => {
    it('should not offer it without permission', async () => {
      await renderPage()

      expect(
        screen.queryByRole('button', { name: 'pages.gameSearch.post' }),
      ).not.toBeInTheDocument()
      expect(
        screen.queryByTestId('dialog-game-search-mounted'),
      ).not.toBeInTheDocument()
    })

    it('should offer it with permission', async () => {
      grantPermissions('gameSearchCreate')

      await renderPage()

      expect(
        screen.getByRole('button', { name: 'pages.gameSearch.post' }),
      ).toBeInTheDocument()
      expect(
        screen.getByTestId('dialog-game-search-mounted'),
      ).toBeInTheDocument()
    })

    it.each([GameSearchStatus.OPEN, GameSearchStatus.RUNNING])(
      'should not offer it while the own search is %s',
      async (status) => {
        grantPermissions('gameSearchCreate')
        useUser().user.value.userId = creator.id
        apiList.mockResolvedValue([
          createSearch(3, 'Rocket League', { status }),
        ])

        await renderPage()

        expect(
          screen.queryByRole('button', { name: 'pages.gameSearch.post' }),
        ).not.toBeInTheDocument()
        expect(screen.getByTestId('game-search-own-hint')).toHaveTextContent(
          'pages.gameSearch.ownSearchHint',
        )
      },
    )

    it('should offer it while only others have a search', async () => {
      grantPermissions('gameSearchCreate')
      useUser().user.value.userId = player.id

      await renderPage()

      expect(
        screen.getByRole('button', { name: 'pages.gameSearch.post' }),
      ).toBeInTheDocument()
      expect(
        screen.queryByTestId('game-search-own-hint'),
      ).not.toBeInTheDocument()
    })

    it('should open the dialog', async () => {
      grantPermissions('gameSearchCreate')
      await renderPage()
      expect(screen.queryByTestId('dialog-game-search')).not.toBeInTheDocument()

      await userEvent.click(
        screen.getByRole('button', { name: 'pages.gameSearch.post' }),
      )

      expect(screen.getByTestId('dialog-game-search')).toBeInTheDocument()
    })

    it('should reload the searches once one is posted', async () => {
      grantPermissions('gameSearchCreate')
      await renderPage()
      apiList.mockResolvedValue([createSearch(5, 'Quake Live'), ...searches])
      await userEvent.click(
        screen.getByRole('button', { name: 'pages.gameSearch.post' }),
      )

      await userEvent.click(
        screen.getByRole('button', { name: 'dialog created' }),
      )
      await flushPromises()

      expect(apiList).toHaveBeenCalledTimes(2)
      expect(gameNames()).toEqual([
        'Quake Live',
        'Rocket League',
        'Counter-Strike 2',
        'Factorio',
      ])
    })
  })

  describe('keeping up to date', () => {
    it('should reload the searches on a live update', async () => {
      await renderPage()
      apiList.mockResolvedValue([searches[1]])

      publishLiveUpdate(LiveUpdateTopic.GAME_SEARCH)
      await flushPromises()

      expect(apiList).toHaveBeenCalledTimes(2)
      expect(gameNames()).toEqual(['Counter-Strike 2'])
    })

    it('should keep the searches when reloading fails', async () => {
      await renderPage()
      apiList.mockResolvedValue(null)

      publishLiveUpdate(LiveUpdateTopic.GAME_SEARCH)
      await flushPromises()

      expect(gameNames()).toEqual([
        'Rocket League',
        'Counter-Strike 2',
        'Factorio',
      ])
    })

    // The viewer clicked join on a card that was stale: the call is refused as the search is full, and the cards of the
    // reloaded list show it
    it('should reload the searches after an action, a refused one too', async () => {
      useUser().user.value.userId = player.id
      grantPermissions('gameSearchJoin')
      const almostFull = createSearch(3, 'Rocket League', {
        maxPlayers: 2,
        players: [creator],
      })
      const full = {
        ...almostFull,
        players: [creator, { id: 3, displayName: 'cem' }],
      }
      apiList.mockResolvedValue([almostFull])
      apiAction.mockResolvedValue(null)
      await renderPage()
      expect(screen.queryByTestId('game-search-full')).not.toBeInTheDocument()
      apiList.mockResolvedValue([full])

      await userEvent.click(screen.getByTestId('game-search-join'))
      await flushPromises()

      expect(apiAction).toHaveBeenCalledWith(3, 'join')
      expect(apiList).toHaveBeenCalledTimes(2)
      expect(screen.getByTestId('game-search-full')).toBeInTheDocument()
      expect(screen.queryByTestId('game-search-join')).not.toBeInTheDocument()
    })
  })
})

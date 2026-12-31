// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, within } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { flushPromises } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import type { GameSearchEntry } from '@repo/shared/src/api/gaming/gameSearch/gameSearchList.schema'
import { GameSearchStatus } from '@repo/shared/src/api/gaming/gameSearch/gameSearchTypes'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import useUser from '~/composables/useUser'
import grantPermissions from '~~/tests/utils/grantPermissions'
import { publishLiveUpdate } from '~~/tests/utils/liveUpdates'
import { renderAsyncComponent } from '~~/tests/utils/renderComponent'
import GameSearchSection from './GameSearchSection.vue'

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

// An open search with one of its 4 places taken, by the creator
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

const full = createSearch(10, 'Quake', {
  maxPlayers: 2,
  players: [creator, player],
})
const running = createSearch(11, 'Factorio', {
  status: GameSearchStatus.RUNNING,
})

const renderSection = (maxEntries = 4) => {
  // the show-more button is a link only with a router
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/:path(.*)*', component: { render: () => null } }],
  })
  return renderAsyncComponent(GameSearchSection, {
    props: { showMoreLink: '/gaming/gameSearch', maxEntries },
    global: { plugins: [router] },
  })
}

const section = () => screen.getByTestId('game-search-section')
const gameNames = () =>
  screen
    .queryAllByTestId('game-search-card')
    .map((card) =>
      within(card).getByTestId('widget-header-text').textContent.trim(),
    )

describe('GameSearchSection', () => {
  beforeEach(() => {
    apiList.mockReset().mockResolvedValue([])
    apiAction.mockReset().mockResolvedValue({})
  })

  describe('without an open search with a free slot', () => {
    it.each([
      ['no searches', []],
      ['only a full search', [full]],
      ['only a running search', [running]],
      ['a full and a running search', [full, running]],
      ['a failed request', null],
    ])('should render nothing for %s', async (_name, searches) => {
      apiList.mockResolvedValue(searches)

      const view = await renderSection()

      expect(view.container.textContent).toBe('')
      expect(
        screen.queryByTestId('game-search-section'),
      ).not.toBeInTheDocument()
      expect(screen.queryByRole('heading')).not.toBeInTheDocument()
      expect(screen.queryByTestId('game-search-card')).not.toBeInTheDocument()
    })
  })

  describe('with open searches', () => {
    it('should head the section and link to the page', async () => {
      apiList.mockResolvedValue([createSearch(1, 'Rocket League')])

      await renderSection()

      // a heading of a section, not the title of the page; the cards under it are titled like on the page
      const header = within(section()).getByTestId('page-header-title')
      expect(header.tagName).toBe('H2')
      expect(header).toHaveTextContent('pages.gameSearch.home.header')
      expect(screen.getByRole('link', { name: /showMore/ })).toHaveAttribute(
        'href',
        '/gaming/gameSearch',
      )
    })

    it('should show the first four in the order of the route', async () => {
      apiList.mockResolvedValue([
        createSearch(6, 'Six'),
        createSearch(5, 'Five'),
        createSearch(4, 'Four'),
        createSearch(3, 'Three'),
        createSearch(2, 'Two'),
        createSearch(1, 'One'),
      ])

      await renderSection()

      expect(gameNames()).toEqual(['Six', 'Five', 'Four', 'Three'])
    })

    it('should show as many as the section allows', async () => {
      apiList.mockResolvedValue([
        createSearch(3, 'Three'),
        createSearch(2, 'Two'),
        createSearch(1, 'One'),
      ])

      await renderSection(2)

      expect(gameNames()).toEqual(['Three', 'Two'])
    })

    it('should leave out the full and running searches without counting them', async () => {
      apiList.mockResolvedValue([
        full,
        createSearch(3, 'Three'),
        createSearch(2, 'Two', { maxPlayers: 4, players: [creator, player] }),
        running,
        createSearch(1, 'One'),
      ])

      await renderSection(3)

      expect(gameNames()).toEqual(['Three', 'Two', 'One'])
    })

    it('should show the cards of the page', async () => {
      apiList.mockResolvedValue([createSearch(1, 'Rocket League')])
      grantPermissions('gameSearchJoin')
      useUser().user.value.userId = player.id

      await renderSection()

      expect(
        within(screen.getByTestId('game-search-card')).getByRole('button', {
          name: 'pages.gameSearch.actions.join',
        }),
      ).toBeInTheDocument()
    })
  })

  describe('reloading', () => {
    it('should show the searches of a live update', async () => {
      apiList.mockResolvedValue([createSearch(1, 'Rocket League')])
      await renderSection()
      apiList.mockResolvedValue([createSearch(2, 'Factorio')])

      publishLiveUpdate(LiveUpdateTopic.GAME_SEARCH)
      await flushPromises()

      expect(apiList).toHaveBeenCalledTimes(2)
      expect(gameNames()).toEqual(['Factorio'])
    })

    it('should show the section once the first search is posted', async () => {
      await renderSection()
      apiList.mockResolvedValue([createSearch(1, 'Rocket League')])

      publishLiveUpdate(LiveUpdateTopic.GAME_SEARCH)
      await flushPromises()

      expect(gameNames()).toEqual(['Rocket League'])
    })

    it('should drop the section once the last search is full', async () => {
      apiList.mockResolvedValue([createSearch(1, 'Rocket League')])
      await renderSection()
      apiList.mockResolvedValue([
        createSearch(1, 'Rocket League', {
          maxPlayers: 2,
          players: [creator, player],
        }),
      ])

      publishLiveUpdate(LiveUpdateTopic.GAME_SEARCH)
      await flushPromises()

      expect(
        screen.queryByTestId('game-search-section'),
      ).not.toBeInTheDocument()
    })

    it('should keep the shown searches when a reload fails', async () => {
      apiList.mockResolvedValue([createSearch(1, 'Rocket League')])
      await renderSection()
      apiList.mockResolvedValue(null)

      publishLiveUpdate(LiveUpdateTopic.GAME_SEARCH)
      await flushPromises()

      expect(apiList).toHaveBeenCalledTimes(2)
      expect(gameNames()).toEqual(['Rocket League'])
    })

    it('should ignore the live updates of other topics', async () => {
      await renderSection()

      publishLiveUpdate(LiveUpdateTopic.TOURNAMENTS)
      await flushPromises()

      expect(apiList).toHaveBeenCalledOnce()
    })

    it('should reload after an action of a card', async () => {
      apiList.mockResolvedValue([createSearch(1, 'Rocket League')])
      grantPermissions('gameSearchJoin')
      useUser().user.value.userId = player.id
      await renderSection()
      apiList.mockResolvedValue([
        createSearch(1, 'Rocket League', { players: [creator, player] }),
      ])

      await userEvent.click(
        screen.getByRole('button', { name: 'pages.gameSearch.actions.join' }),
      )
      await flushPromises()

      expect(apiAction).toHaveBeenCalledWith(1, 'join')
      expect(apiList).toHaveBeenCalledTimes(2)
      expect(
        screen.getByRole('button', { name: 'pages.gameSearch.actions.leave' }),
      ).toBeInTheDocument()
    })
  })
})

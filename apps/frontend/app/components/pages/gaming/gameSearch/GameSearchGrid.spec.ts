// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor, within } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import type { GameSearchEntry } from '@repo/shared/src/api/gaming/gameSearch/gameSearchList.schema'
import { GameSearchStatus } from '@repo/shared/src/api/gaming/gameSearch/gameSearchTypes'
import type { ListGameServerEntry } from '@repo/shared/src/api/gaming/gameServer/listGameServer.schema'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { publishLiveUpdate } from '~~/tests/utils/liveUpdates'
import useUser from '~/composables/useUser'
import grantPermissions from '~~/tests/utils/grantPermissions'
import renderComponent from '~~/tests/utils/renderComponent'
import GameSearchGrid from './GameSearchGrid.vue'

const { apiAction, apiServers } = vi.hoisted(() => ({
  apiAction: vi.fn(),
  apiServers: vi.fn(),
}))
vi.mock('~/composables/pages/gaming/useGameServers', () => ({
  default: () => ({ apiList: apiServers }),
}))
// The requests are mocked, the permissions follow the logged in user like in the app
vi.mock('~/composables/pages/gaming/useGameSearch', async (importOriginal) => {
  const { default: useGameSearch } =
    await importOriginal<
      typeof import('~/composables/pages/gaming/useGameSearch')
    >()
  return {
    default: () => ({ ...useGameSearch(), apiAction }),
  }
})

const creator = { id: 1, displayName: 'anna' }
const player = { id: 2, displayName: 'ben' }

const open: GameSearchEntry = {
  id: 5,
  gameName: 'Counter-Strike 2',
  gameEtiId: 'cs2',
  note: 'Wingman on Inferno',
  maxPlayers: 3,
  status: GameSearchStatus.OPEN,
  creatorUserId: creator.id,
  createdAt: '2019-11-22T13:40:00.000Z',
  statusChangedAt: '2019-11-22T13:40:00.000Z',
  players: [creator, player],
}
const running: GameSearchEntry = {
  ...open,
  id: 6,
  gameName: 'Rocket League',
  gameEtiId: null,
  status: GameSearchStatus.RUNNING,
}

const logIn = (userId: number, ...routeNames: string[]) => {
  grantPermissions(...routeNames)
  useUser().user.value.userId = userId
}

const renderGrid = (searches: GameSearchEntry[] = [open]) => {
  return renderComponent(GameSearchGrid, { props: { searches } })
}

// The confirmation is a dialog of its own, its button has the label of the action like the one of the card
const confirmDialog = async () => within(await screen.findByRole('dialog'))

describe('GameSearchGrid', () => {
  beforeEach(() => {
    apiAction.mockReset().mockResolvedValue({})
    apiServers.mockReset().mockResolvedValue([])
  })

  it('should show a card per search in the order it was given', () => {
    renderGrid([running, open])

    const cards = screen.getAllByTestId('game-search-card')
    expect(cards).toHaveLength(2)
    expect(cards[0]).toHaveTextContent('Rocket League')
    expect(cards[1]).toHaveTextContent('Counter-Strike 2')
  })

  it('should show the cards without a button to a viewer who is not logged in', () => {
    renderGrid([open, running])

    expect(screen.getAllByTestId('game-search-card')).toHaveLength(2)
    expect(screen.getAllByTestId('game-search-player')).toHaveLength(4)
    expect(screen.queryAllByRole('button')).toEqual([])
  })

  it('should show the cards without a button to a user whose group has no permission', () => {
    logIn(3)

    renderGrid([open, running])

    expect(screen.getAllByTestId('game-search-card')).toHaveLength(2)
    expect(screen.queryAllByRole('button')).toEqual([])
  })

  it('should offer only what the permissions of the user allow', () => {
    logIn(creator.id, 'gameSearchJoin')

    renderGrid()

    // the creator can't leave their own search and may not change its status
    expect(screen.queryAllByRole('button')).toEqual([])
  })

  describe('join', () => {
    it('should join the search and tell that something changed', async () => {
      logIn(3, 'gameSearchJoin')
      const view = renderGrid()

      await userEvent.click(screen.getByTestId('game-search-join'))

      expect(apiAction).toHaveBeenCalledExactlyOnceWith(5, 'join')
      await waitFor(() => {
        expect(view.emitted('changed')).toHaveLength(1)
      })
    })

    it('should tell that something changed when the join failed', async () => {
      // e.g. the search filled up meanwhile: the page refetches and shows it full
      logIn(3, 'gameSearchJoin')
      apiAction.mockResolvedValue(null)
      const view = renderGrid()

      await userEvent.click(screen.getByTestId('game-search-join'))

      expect(apiAction).toHaveBeenCalledExactlyOnceWith(5, 'join')
      await waitFor(() => {
        expect(view.emitted('changed')).toHaveLength(1)
      })
    })

    it('should leave a search the user is in', async () => {
      logIn(player.id, 'gameSearchJoin')
      const view = renderGrid([running])

      await userEvent.click(screen.getByTestId('game-search-leave'))

      expect(apiAction).toHaveBeenCalledExactlyOnceWith(6, 'leave')
      await waitFor(() => {
        expect(view.emitted('changed')).toHaveLength(1)
      })
    })
  })

  describe('while a request is pending', () => {
    // the request of the first click, which stays open until the spec ends it
    const holdRequest = () => {
      let finish: (response: unknown) => void = () => undefined
      apiAction.mockReturnValueOnce(
        new Promise((resolve) => {
          finish = resolve
        }),
      )
      return (response: unknown) => {
        finish(response)
      }
    }

    it('should send a second click on the same button only once', async () => {
      // the second request would be refused as a status change that is no change, with an error toast
      logIn(creator.id, 'gameSearchUpdateStatus')
      const finish = holdRequest()
      const view = renderGrid()

      await userEvent.click(screen.getByTestId('game-search-start'))
      await userEvent.click(screen.getByTestId('game-search-start'))
      finish({})

      expect(apiAction).toHaveBeenCalledExactlyOnceWith(5, 'start')
      await waitFor(() => {
        expect(view.emitted('changed')).toHaveLength(1)
      })
    })

    it('should show the pressed button as loading and hold back the other buttons', async () => {
      logIn(creator.id, 'gameSearchUpdateStatus')
      const finish = holdRequest()
      renderGrid([open, { ...open, id: 7, gameName: 'Quake Live' }])
      const [pressed, other] = screen.getAllByTestId('game-search-start')

      await userEvent.click(pressed)

      expect(pressed).toHaveClass('v-btn--loading')
      expect(other).toBeDisabled()
      expect(other).not.toHaveClass('v-btn--loading')
      finish({})
      await waitFor(() => {
        expect(other).toBeEnabled()
      })
      expect(pressed).not.toHaveClass('v-btn--loading')
    })

    it('should send an action again once the request is over, also a failed one', async () => {
      logIn(creator.id, 'gameSearchUpdateStatus')
      const finish = holdRequest()
      const view = renderGrid()

      await userEvent.click(screen.getByTestId('game-search-start'))
      finish(null)
      await waitFor(() => {
        expect(view.emitted('changed')).toHaveLength(1)
      })
      await userEvent.click(screen.getByTestId('game-search-start'))

      expect(apiAction).toHaveBeenCalledTimes(2)
      await waitFor(() => {
        expect(view.emitted('changed')).toHaveLength(2)
      })
    })
  })

  describe('status', () => {
    it('should start a search without asking', async () => {
      logIn(creator.id, 'gameSearchUpdateStatus')
      const view = renderGrid()

      await userEvent.click(screen.getByTestId('game-search-start'))

      expect(apiAction).toHaveBeenCalledExactlyOnceWith(5, 'start')
      await waitFor(() => {
        expect(view.emitted('changed')).toHaveLength(1)
      })
    })

    it.each([
      ['reopen', 'game-search-reopen'],
      ['finish', 'game-search-finish'],
    ])('should %s a running search without asking', async (action, testId) => {
      logIn(creator.id, 'gameSearchUpdateStatus')
      renderGrid([running])

      await userEvent.click(screen.getByTestId(testId))

      expect(apiAction).toHaveBeenCalledExactlyOnceWith(6, action)
    })

    it('should cancel a search only after the creator confirmed', async () => {
      logIn(creator.id, 'gameSearchUpdateStatus')
      const view = renderGrid()

      await userEvent.click(screen.getByTestId('game-search-cancel'))
      const dialog = await confirmDialog()

      expect(dialog.getByTestId('dialog-confirm-text')).toHaveTextContent(
        'pages.gameSearch.confirmCancel',
      )
      expect(useI18n().t).toHaveBeenCalledWith(
        'pages.gameSearch.confirmCancel',
        { game: 'Counter-Strike 2', creator: 'anna' },
      )
      expect(apiAction).not.toHaveBeenCalled()

      await userEvent.click(
        dialog.getByRole('button', { name: 'pages.gameSearch.actions.cancel' }),
      )

      expect(apiAction).toHaveBeenCalledExactlyOnceWith(5, 'cancel')
      await waitFor(() => {
        expect(view.emitted('changed')).toHaveLength(1)
      })
    })

    it('should do nothing when the creator declines to cancel', async () => {
      logIn(creator.id, 'gameSearchUpdateStatus')
      const view = renderGrid()

      await userEvent.click(screen.getByTestId('game-search-cancel'))
      const dialog = await confirmDialog()
      await userEvent.click(dialog.getByRole('button', { name: 'form.cancel' }))

      expect(apiAction).not.toHaveBeenCalled()
      expect(view.emitted('changed')).toBeUndefined()
    })
  })

  describe('remove', () => {
    it('should remove a search after confirming, whoever posted it', async () => {
      logIn(3, 'gameSearchRemove')
      const view = renderGrid()

      expect(screen.queryByTestId('game-search-join')).not.toBeInTheDocument()
      await userEvent.click(screen.getByTestId('game-search-remove'))
      const dialog = await confirmDialog()

      expect(dialog.getByTestId('dialog-confirm-text')).toHaveTextContent(
        'pages.gameSearch.confirmRemove',
      )
      expect(apiAction).not.toHaveBeenCalled()

      await userEvent.click(
        dialog.getByRole('button', { name: 'pages.gameSearch.actions.remove' }),
      )

      expect(apiAction).toHaveBeenCalledExactlyOnceWith(5, 'remove')
      await waitFor(() => {
        expect(view.emitted('changed')).toHaveLength(1)
      })
    })

    it('should do nothing when the organizer declines to remove', async () => {
      logIn(3, 'gameSearchRemove')
      const view = renderGrid()

      await userEvent.click(screen.getByTestId('game-search-remove'))
      const dialog = await confirmDialog()
      await userEvent.click(dialog.getByRole('button', { name: 'form.cancel' }))

      expect(apiAction).not.toHaveBeenCalled()
      expect(view.emitted('changed')).toBeUndefined()
    })

    it('should act on the card that was pressed', async () => {
      logIn(3, 'gameSearchRemove')
      renderGrid([open, running])

      const cards = screen.getAllByTestId('game-search-card')
      await userEvent.click(within(cards[1]).getByTestId('game-search-remove'))
      const dialog = await confirmDialog()
      // the question names the search of the pressed card
      expect(useI18n().t).toHaveBeenCalledWith(
        'pages.gameSearch.confirmRemove',
        { game: 'Rocket League', creator: 'anna' },
      )
      await userEvent.click(
        dialog.getByRole('button', { name: 'pages.gameSearch.actions.remove' }),
      )

      expect(apiAction).toHaveBeenCalledExactlyOnceWith(6, 'remove')
    })
  })

  describe('servers', () => {
    // the backend builds the address, without a port for a server on the GameDig default
    const server = (
      id: number,
      gameName: string,
      online: boolean | null,
      port = String(27014 + id),
    ): ListGameServerEntry => ({
      id,
      gamedigId: 'counterstrike2',
      ip: '10.0.0.5',
      port,
      customServer: online === null,
      gameName,
      info: {
        online,
        map: null,
        maxPlayers: null,
        serverName: null,
        socketAddress: port === '' ? '10.0.0.5' : `10.0.0.5:${port}`,
        players: [],
        bots: [],
        agentOffline: false,
      },
    })

    it('should show the online servers of its game on each card', async () => {
      apiServers.mockResolvedValue([
        server(1, 'Counter-Strike 2', true),
        server(2, 'Counter-Strike 2', false),
        server(3, 'Counter-Strike 2', null),
        server(4, 'Rocket League', true),
      ])

      renderGrid([open, running])

      await waitFor(() => {
        expect(screen.getAllByTestId('game-search-server')).toHaveLength(2)
      })
      const [csCard, rlCard] = screen.getAllByTestId('game-search-card')
      expect(
        within(csCard).getByTestId('game-search-server'),
      ).toHaveTextContent('10.0.0.5:27015')
      expect(
        within(rlCard).getByTestId('game-search-server'),
      ).toHaveTextContent('10.0.0.5:27018')
    })

    it('should show a server without a port by its address alone', async () => {
      apiServers.mockResolvedValue([server(1, 'Counter-Strike 2', true, '')])

      renderGrid()

      const shown = await screen.findByTestId('game-search-server')
      expect(shown).toHaveTextContent('10.0.0.5')
      expect(shown).not.toHaveTextContent('10.0.0.5:')
    })

    it('should reload the servers on their live update', async () => {
      renderGrid()
      await waitFor(() => {
        expect(apiServers).toHaveBeenCalledOnce()
      })
      apiServers.mockResolvedValue([server(1, 'Counter-Strike 2', true)])

      publishLiveUpdate(LiveUpdateTopic.GAME_SERVERS)

      expect(
        await screen.findByTestId('game-search-server'),
      ).toBeInTheDocument()
    })

    it('should keep the shown servers when a reload fails', async () => {
      apiServers.mockResolvedValue([server(1, 'Counter-Strike 2', true)])
      renderGrid()
      await screen.findByTestId('game-search-server')
      apiServers.mockResolvedValue(null)

      publishLiveUpdate(LiveUpdateTopic.GAME_SERVERS)
      await waitFor(() => {
        expect(apiServers).toHaveBeenCalledTimes(2)
      })

      expect(screen.getByTestId('game-search-server')).toBeInTheDocument()
    })
  })
})

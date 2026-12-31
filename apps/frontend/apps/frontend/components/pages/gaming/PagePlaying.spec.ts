// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { computed, defineComponent, h } from 'vue'
import { screen, within } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import type { GamesListPayloadSchema } from '@repo/shared/src/api/gaming/playing/gamesList.schema'
import { renderAsyncComponent } from '~~/tests/utils/renderComponent'
import { flushPromises } from '@vue/test-utils'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { publishLiveUpdate } from '~~/tests/utils/liveUpdates'
import usePlaying from '~/composables/pages/gaming/usePlaying'
import useUser from '~/composables/useUser'
import pollInterval from '~/utils/pollInterval'
import PagePlaying from './PagePlaying.vue'

vi.mock('~/composables/pages/gaming/usePlaying', () => ({ default: vi.fn() }))

const playing: GamesListPayloadSchema = [
  {
    gameName: 'Counter-Strike 2',
    gamedigId: 'counterstrike2',
    etiGameId: 'cs2',
    playerAmount: 2,
    players: [
      { name: 'Alice', id: 1, userId: 5, isLinked: true },
      { name: 'Bob', id: 2, userId: null, isLinked: false },
    ],
  },
  {
    gameName: 'Minecraft',
    gamedigId: null,
    etiGameId: 'minecraft',
    playerAmount: 1,
    players: [{ name: 'Carol', id: 3, userId: 9, isLinked: true }],
  },
  {
    gameName: 'Factorio',
    gamedigId: null,
    etiGameId: 'factorio',
    playerAmount: 0,
    players: [],
  },
]

// VImg only loads its image once it intersects the viewport, which never
// happens in jsdom
const ImageWithFallback = defineComponent({
  props: {
    src: { type: String, default: '' },
    alt: { type: String, default: '' },
  },
  setup: (props) => () => h('img', { src: props.src, alt: props.alt }),
})

const mockPlaying = (
  isAllowedToDelete = false,
  isAllowedToDeleteMachine = false,
  { isAllowedToClaim = false, isAllowedToEditLink = false } = {},
) => {
  const $playing = {
    apiList: vi.fn().mockResolvedValue(playing),
    apiDelete: vi.fn().mockResolvedValue({ etiGameId: 'minecraft' }),
    apiDeleteMachine: vi.fn().mockResolvedValue({ id: 1 }),
    isAllowedToDelete: computed(() => isAllowedToDelete),
    isAllowedToDeleteMachine: computed(() => isAllowedToDeleteMachine),
    apiClaim: vi.fn().mockResolvedValue(true),
    apiUnclaim: vi.fn().mockResolvedValue(true),
    apiSetLink: vi.fn().mockResolvedValue(true),
    apiLinkCandidates: vi.fn().mockResolvedValue([
      { id: 5, name: 'Alice' },
      { id: 9, name: 'Carol' },
    ]),
    isAllowedToClaim: computed(() => isAllowedToClaim),
    isAllowedToEditLink: computed(() => isAllowedToEditLink),
  }
  vi.mocked(usePlaying).mockReturnValue($playing)
  return $playing
}

const renderPage = (props: InstanceType<typeof PagePlaying>['$props'] = {}) => {
  return renderAsyncComponent(PagePlaying, {
    props,
    global: {
      stubs: { ImageWithFallback },
      // shows the number a pluralized translation is chosen by and the name of a named one
      mocks: {
        $t: (key: string, argument?: number | { name: string }) => {
          if (argument === undefined) {
            return key
          }
          return typeof argument === 'number'
            ? `${key}(${argument})`
            : `${key}(${argument.name})`
        },
      },
    },
  })
}

const openPlayerMenu = async (name: string) => {
  await userEvent.click(screen.getByText(name))
  return await screen.findByTestId('playing-player-menu')
}

const getGameWidget = (gameName: string) => {
  return screen
    .getByRole('heading', { name: gameName })
    .closest<HTMLElement>('.widget')!
}

describe('PagePlaying', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('should render the played games with their players', async () => {
    mockPlaying()

    await renderPage()

    const counterStrike = getGameWidget('Counter-Strike 2')
    expect(counterStrike).toHaveTextContent('pages.gaming.playing.players(2)')
    expect(within(counterStrike).getByText('Alice')).toBeInTheDocument()
    expect(within(counterStrike).getByText('Bob')).toBeInTheDocument()
    expect(getGameWidget('Minecraft')).toHaveTextContent(
      'pages.gaming.playing.players(1)',
    )
    expect(getGameWidget('Minecraft')).toHaveTextContent('Carol')
    expect(getGameWidget('Factorio')).toHaveTextContent(
      'pages.gaming.playing.players(0)',
    )
  })

  it('should render the eti image of each game', async () => {
    mockPlaying()

    await renderPage()

    expect(screen.getByRole('img', { name: 'Minecraft' })).toHaveAttribute(
      'src',
      'http://localhost:3000/public/images/eti/minecraft.webp',
    )
  })

  it('should only render the first games when maxEntries is set', async () => {
    mockPlaying()

    await renderPage({ maxEntries: 2 })

    expect(screen.getByText('Counter-Strike 2')).toBeInTheDocument()
    expect(screen.getByText('Minecraft')).toBeInTheDocument()
    expect(screen.queryByText('Factorio')).not.toBeInTheDocument()
  })

  it.each([[[]], [null]])(
    'should render a hint when the game list is %j',
    async (list) => {
      const $playing = mockPlaying()
      $playing.apiList.mockResolvedValue(list)

      await renderPage()

      expect(
        screen.getByText('pages.gaming.playing.noGames'),
      ).toBeInTheDocument()
    },
  )

  it('should not render the hint while games are played', async () => {
    mockPlaying()

    await renderPage()

    expect(
      screen.queryByText('pages.gaming.playing.noGames'),
    ).not.toBeInTheDocument()
  })

  it('should filter the games by their name', async () => {
    mockPlaying()
    await renderPage()

    await userEvent.type(
      within(screen.getByTestId('playing-filter')).getByRole('textbox'),
      'mine',
    )

    expect(screen.getByText('Minecraft')).toBeInTheDocument()
    expect(screen.queryByText('Counter-Strike 2')).not.toBeInTheDocument()
    expect(screen.queryByText('Factorio')).not.toBeInTheDocument()
  })

  it('should filter the games by a player', async () => {
    mockPlaying()
    await renderPage()

    await userEvent.type(
      within(screen.getByTestId('playing-filter')).getByRole('textbox'),
      'bob',
    )

    expect(screen.getByText('Counter-Strike 2')).toBeInTheDocument()
    expect(screen.queryByText('Minecraft')).not.toBeInTheDocument()
  })

  it('should tell when nothing matches the filter', async () => {
    mockPlaying()
    await renderPage()

    await userEvent.type(
      within(screen.getByTestId('playing-filter')).getByRole('textbox'),
      'tetris',
    )

    expect(screen.getByTestId('playing-empty')).toHaveTextContent(
      'pages.gaming.playing.noMatch',
    )
  })

  it('should offer no filter in the preview of the home page', async () => {
    mockPlaying()

    await renderPage({ maxEntries: 2 })

    expect(screen.queryByTestId('playing-filter')).not.toBeInTheDocument()
  })

  it('should offer no filter while nothing is played', async () => {
    const $playing = mockPlaying()
    $playing.apiList.mockResolvedValue([])

    await renderPage()

    expect(screen.queryByTestId('playing-filter')).not.toBeInTheDocument()
  })

  it('should reload the games every poll interval while the live updates are down', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const $playing = mockPlaying()
    await renderPage()
    $playing.apiList.mockResolvedValue([
      {
        gameName: 'Terraria',
        gamedigId: null,
        etiGameId: 'terraria',
        playerAmount: 1,
        players: [{ name: 'Dave', id: 4 }],
      },
    ])

    await vi.advanceTimersByTimeAsync(pollInterval)

    expect($playing.apiList).toHaveBeenCalledTimes(2)
    expect(screen.getByText('Terraria')).toBeInTheDocument()
    expect(screen.queryByText('Minecraft')).not.toBeInTheDocument()
  })

  it('should reload the games on a live update', async () => {
    const $playing = mockPlaying()
    await renderPage()
    $playing.apiList.mockResolvedValue([
      {
        gameName: 'Terraria',
        gamedigId: null,
        etiGameId: 'terraria',
        playerAmount: 1,
        players: [{ name: 'Dave', id: 4 }],
      },
    ])

    publishLiveUpdate(LiveUpdateTopic.PLAYING)
    await flushPromises()

    expect($playing.apiList).toHaveBeenCalledTimes(2)
    expect(screen.getByText('Terraria')).toBeInTheDocument()
    expect(screen.queryByText('Minecraft')).not.toBeInTheDocument()
  })

  it('should keep the games when a reload fails', async () => {
    const $playing = mockPlaying()
    await renderPage()
    $playing.apiList.mockResolvedValue(null)

    publishLiveUpdate(LiveUpdateTopic.PLAYING)
    await flushPromises()

    expect(getGameWidget('Minecraft')).toHaveTextContent('Carol')
  })

  it('should stop reloading once unmounted', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const $playing = mockPlaying()
    const view = await renderPage()

    view.unmount()
    await vi.advanceTimersByTimeAsync(pollInterval * 3)

    expect($playing.apiList).toHaveBeenCalledTimes(1)
  })

  it('should never show an add button', async () => {
    mockPlaying(true)

    await renderPage()

    expect(screen.queryByTestId('dialog-open-add')).not.toBeInTheDocument()
  })

  it.each([
    [false, 0],
    [true, 3],
  ])(
    'should render a delete button per game when allowed to delete is %s',
    async (isAllowedToDelete, amount) => {
      mockPlaying(isAllowedToDelete)

      await renderPage()

      expect(screen.queryAllByTestId('button-delete')).toHaveLength(amount)
    },
  )

  it('should name the game in the delete confirmation', async () => {
    mockPlaying(true)
    await renderPage()

    await userEvent.click(
      within(getGameWidget('Minecraft')).getByTestId('button-delete'),
    )

    expect(
      await screen.findByText('dialog.confirm.textNamed'),
    ).toBeInTheDocument()
    expect(useI18n().t).toHaveBeenCalledWith('dialog.confirm.textNamed', {
      name: 'Minecraft',
    })
  })

  it('should remove a game after confirming without reloading the list', async () => {
    const $playing = mockPlaying(true)
    await renderPage()

    await userEvent.click(
      within(getGameWidget('Minecraft')).getByTestId('button-delete'),
    )
    await userEvent.click(
      await screen.findByRole('button', { name: 'form.delete' }),
    )

    expect($playing.apiDelete).toHaveBeenCalledExactlyOnceWith('minecraft')
    expect($playing.apiList).toHaveBeenCalledTimes(1)
    expect(screen.queryByText('Minecraft')).not.toBeInTheDocument()
    expect(screen.getByText('Counter-Strike 2')).toBeInTheDocument()
  })

  it('should keep the game when removing it fails', async () => {
    const $playing = mockPlaying(true)
    $playing.apiDelete.mockResolvedValue(null)
    await renderPage()

    await userEvent.click(
      within(getGameWidget('Minecraft')).getByTestId('button-delete'),
    )
    await userEvent.click(
      await screen.findByRole('button', { name: 'form.delete' }),
    )

    expect($playing.apiDelete).toHaveBeenCalledExactlyOnceWith('minecraft')
    expect(screen.getByText('Minecraft')).toBeInTheDocument()
  })

  it.each([
    [false, 0],
    [true, 3],
  ])(
    'should render a remove button per player when allowed to remove a machine is %s',
    async (isAllowedToDeleteMachine, amount) => {
      mockPlaying(false, isAllowedToDeleteMachine)

      await renderPage()

      expect(
        screen.queryAllByRole('button', {
          name: /^pages\.gaming\.playing\.removeMachine/,
        }),
      ).toHaveLength(amount)
    },
  )

  it('should remove one machine after confirming and keep the other players', async () => {
    const $playing = mockPlaying(false, true)
    await renderPage()

    await userEvent.click(
      screen.getByRole('button', {
        name: 'pages.gaming.playing.removeMachine(Alice)',
      }),
    )
    expect(useI18n().t).toHaveBeenCalledWith('dialog.confirm.textNamed', {
      name: 'Alice',
    })
    await userEvent.click(
      await screen.findByRole('button', { name: 'form.delete' }),
    )

    expect($playing.apiDeleteMachine).toHaveBeenCalledExactlyOnceWith(1)
    expect($playing.apiList).toHaveBeenCalledTimes(1)
    const counterStrike = getGameWidget('Counter-Strike 2')
    expect(within(counterStrike).queryByText('Alice')).not.toBeInTheDocument()
    expect(within(counterStrike).getByText('Bob')).toBeInTheDocument()
    expect(counterStrike).toHaveTextContent('pages.gaming.playing.players(1)')
  })

  it('should take a game off the list once its last machine is removed', async () => {
    const $playing = mockPlaying(false, true)
    $playing.apiDeleteMachine.mockResolvedValue({ id: 3 })
    await renderPage()

    await userEvent.click(
      screen.getByRole('button', {
        name: 'pages.gaming.playing.removeMachine(Carol)',
      }),
    )
    await userEvent.click(
      await screen.findByRole('button', { name: 'form.delete' }),
    )

    expect($playing.apiDeleteMachine).toHaveBeenCalledExactlyOnceWith(3)
    expect(screen.queryByText('Minecraft')).not.toBeInTheDocument()
  })

  it('should keep the player when removing the machine fails', async () => {
    const $playing = mockPlaying(false, true)
    $playing.apiDeleteMachine.mockResolvedValue(null)
    await renderPage()

    await userEvent.click(
      screen.getByRole('button', {
        name: 'pages.gaming.playing.removeMachine(Alice)',
      }),
    )
    await userEvent.click(
      await screen.findByRole('button', { name: 'form.delete' }),
    )

    expect($playing.apiDeleteMachine).toHaveBeenCalledOnce()
    expect(
      within(getGameWidget('Counter-Strike 2')).getByText('Alice'),
    ).toBeInTheDocument()
  })

  it('should keep the player when the removal is canceled', async () => {
    const $playing = mockPlaying(false, true)
    await renderPage()

    await userEvent.click(
      screen.getByRole('button', {
        name: 'pages.gaming.playing.removeMachine(Alice)',
      }),
    )
    await userEvent.click(
      await screen.findByRole('button', { name: 'form.cancel' }),
    )

    expect($playing.apiDeleteMachine).not.toHaveBeenCalled()
    expect(
      within(getGameWidget('Counter-Strike 2')).getByText('Alice'),
    ).toBeInTheDocument()
  })

  it('should show "That\'s me" on an unlinked chip for a user holding playingClaim', async () => {
    const $playing = mockPlaying(false, false, { isAllowedToClaim: true })
    useUser().user.value.userId = 5
    await renderPage()

    const menu = await openPlayerMenu('Bob')
    const claim = within(menu).getByTestId('playing-claim')
    expect(claim).toHaveTextContent('pages.gaming.playing.claim')
    expect(
      within(menu).queryByTestId('playing-unclaim'),
    ).not.toBeInTheDocument()
    expect(
      within(menu).queryByTestId('playing-link-picker'),
    ).not.toBeInTheDocument()
    await userEvent.click(claim)
    await flushPromises()

    expect($playing.apiClaim).toHaveBeenCalledExactlyOnceWith(2)
    expect($playing.apiList).toHaveBeenCalledTimes(2)
  })

  it('should not offer a claim on a chip linked to someone else', async () => {
    mockPlaying(false, false, { isAllowedToClaim: true })
    useUser().user.value.userId = 5
    await renderPage()

    await userEvent.click(screen.getByText('Carol'))
    await flushPromises()

    expect(screen.queryByTestId('playing-player-menu')).not.toBeInTheDocument()
  })

  it('should show "That\'s not me" on the user\'s own chip', async () => {
    const $playing = mockPlaying(false, false, { isAllowedToClaim: true })
    useUser().user.value.userId = 5
    await renderPage()

    const menu = await openPlayerMenu('Alice')
    const unclaim = within(menu).getByTestId('playing-unclaim')
    expect(unclaim).toHaveTextContent('pages.gaming.playing.unclaim')
    expect(within(menu).queryByTestId('playing-claim')).not.toBeInTheDocument()
    await userEvent.click(unclaim)
    await flushPromises()

    expect($playing.apiUnclaim).toHaveBeenCalledExactlyOnceWith(1)
    expect($playing.apiList).toHaveBeenCalledTimes(2)
  })

  it('should not refresh when a claim fails', async () => {
    const $playing = mockPlaying(false, false, { isAllowedToClaim: true })
    $playing.apiClaim.mockResolvedValue(null)
    useUser().user.value.userId = 5
    await renderPage()

    const menu = await openPlayerMenu('Bob')
    await userEvent.click(within(menu).getByTestId('playing-claim'))
    await flushPromises()

    expect($playing.apiClaim).toHaveBeenCalledOnce()
    expect($playing.apiList).toHaveBeenCalledTimes(1)
  })

  it('should show no menu without a claim or link permission', async () => {
    const $playing = mockPlaying()
    useUser().user.value.userId = 5
    await renderPage()

    await userEvent.click(screen.getByText('Bob'))
    await flushPromises()

    expect(screen.queryByTestId('playing-player-menu')).not.toBeInTheDocument()
    expect($playing.apiLinkCandidates).not.toHaveBeenCalled()
  })

  it('should show the link menu to a holder of playingLinkEdit', async () => {
    const $playing = mockPlaying(false, false, { isAllowedToEditLink: true })
    await renderPage()

    const menu = await openPlayerMenu('Carol')
    expect(within(menu).getByTestId('playing-link-picker')).toBeInTheDocument()
    expect(within(menu).getByTestId('playing-link-clear')).toHaveTextContent(
      'pages.gaming.playing.clearLink',
    )
    expect(within(menu).queryByTestId('playing-claim')).not.toBeInTheDocument()
    expect($playing.apiLinkCandidates).toHaveBeenCalledOnce()
  })

  it('should link a player to the picked user', async () => {
    const $playing = mockPlaying(false, false, { isAllowedToEditLink: true })
    await renderPage()

    await openPlayerMenu('Bob')
    await userEvent.click(
      screen.getByRole('combobox', { name: 'pages.gaming.playing.linkUser' }),
    )
    await userEvent.click(await screen.findByRole('option', { name: 'Carol' }))
    await flushPromises()

    expect($playing.apiSetLink).toHaveBeenCalledExactlyOnceWith(2, 9)
    expect($playing.apiList).toHaveBeenCalledTimes(2)
  })

  it('should not offer to clear the link of an unlinked player', async () => {
    mockPlaying(false, false, { isAllowedToEditLink: true })
    await renderPage()

    const menu = await openPlayerMenu('Bob')
    expect(
      within(menu).queryByTestId('playing-link-clear'),
    ).not.toBeInTheDocument()
  })

  // the list hides a user who is not active, but the link stays until staff clear it
  it('should offer to clear a link whose user is not active', async () => {
    const $playing = mockPlaying(false, false, { isAllowedToEditLink: true })
    $playing.apiList.mockResolvedValue([
      {
        ...playing[0],
        players: [{ name: 'Bob', id: 2, userId: null, isLinked: true }],
      },
    ])
    await renderPage()

    const menu = await openPlayerMenu('Bob')
    await userEvent.click(within(menu).getByTestId('playing-link-clear'))
    await flushPromises()

    expect($playing.apiSetLink).toHaveBeenCalledExactlyOnceWith(2, null)
  })

  it('should clear the link of a player', async () => {
    const $playing = mockPlaying(false, false, { isAllowedToEditLink: true })
    await renderPage()

    const menu = await openPlayerMenu('Carol')
    await userEvent.click(within(menu).getByTestId('playing-link-clear'))
    await flushPromises()

    expect($playing.apiSetLink).toHaveBeenCalledExactlyOnceWith(3, null)
    expect($playing.apiList).toHaveBeenCalledTimes(2)
  })
})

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

// a start of today in the faked clock of the specs that read it
const startedAt = '2026-12-15T18:30:00.000Z'

const playing: GamesListPayloadSchema = [
  {
    gameName: 'Counter-Strike 2',
    gamedigId: 'counterstrike2',
    etiGameId: 'cs2',
    playerAmount: 2,
    players: [
      { name: 'Alice', id: 1, userId: 5, isLinked: true, startedAt },
      { name: 'Bob', id: 2, userId: null, isLinked: false, startedAt },
    ],
  },
  {
    gameName: 'Minecraft',
    gamedigId: null,
    etiGameId: 'minecraft',
    playerAmount: 1,
    players: [{ name: 'Carol', id: 3, userId: 9, isLinked: true, startedAt }],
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
      // shows the number a pluralized translation is chosen by and the values of a named one
      mocks: {
        $t: (key: string, argument?: number | Record<string, string>) => {
          if (argument === undefined) {
            return key
          }
          return typeof argument === 'number'
            ? `${key}(${argument})`
            : `${key}(${Object.values(argument).join(',')})`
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

  it('should render a hint when no game is played', async () => {
    const $playing = mockPlaying()
    $playing.apiList.mockResolvedValue([])

    await renderPage()

    expect(screen.getByText('pages.gaming.playing.noGames')).toBeInTheDocument()
    expect(screen.queryByTestId('load-failed')).not.toBeInTheDocument()
  })

  // a failed first load is no empty party
  it('should offer a retry in place of the hint when the first load fails', async () => {
    const $playing = mockPlaying()
    $playing.apiList.mockResolvedValue(null)
    await renderPage()

    expect(screen.getByTestId('load-failed')).toBeInTheDocument()
    expect(
      screen.queryByText('pages.gaming.playing.noGames'),
    ).not.toBeInTheDocument()

    $playing.apiList.mockResolvedValue(playing)
    await userEvent.click(
      within(screen.getByTestId('load-failed')).getByRole('button'),
    )
    await flushPromises()

    expect(screen.getByText('Minecraft')).toBeInTheDocument()
  })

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
        players: [
          { name: 'Dave', id: 4, userId: null, isLinked: false, startedAt },
        ],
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
        players: [
          { name: 'Dave', id: 4, userId: null, isLinked: false, startedAt },
        ],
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
    'should render an end button per game when allowed to delete is %s',
    async (isAllowedToDelete, amount) => {
      mockPlaying(isAllowedToDelete)

      await renderPage()

      expect(screen.queryAllByTestId('playing-end-sessions')).toHaveLength(
        amount,
      )
      expect(screen.queryByTestId('button-delete')).not.toBeInTheDocument()
    },
  )

  it('should name the game on its end button', async () => {
    mockPlaying(true)
    await renderPage()

    expect(
      within(getGameWidget('Minecraft')).getByTestId('playing-end-sessions'),
    ).toHaveAccessibleName('pages.gaming.playing.endSessionsOf(Minecraft)')
  })

  // ending sessions deletes nothing and a running launcher brings them back, so the dialog says that
  it('should ask to end the sessions of the game, not to delete it', async () => {
    mockPlaying(true)
    await renderPage()

    await userEvent.click(
      within(getGameWidget('Counter-Strike 2')).getByTestId(
        'playing-end-sessions',
      ),
    )

    expect(
      await screen.findByText('pages.gaming.playing.endSessionsText'),
    ).toBeInTheDocument()
    expect(useI18n().t).toHaveBeenCalledWith(
      'pages.gaming.playing.endSessionsText',
      { game: 'Counter-Strike 2', n: 2 },
      2,
    )
    expect(screen.getByText('pages.gaming.playing.endHint')).toBeInTheDocument()
    expect(
      screen.queryByTestId('dialog-confirm-irreversible'),
    ).not.toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'pages.gaming.playing.endSessions' }),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'form.delete' }),
    ).not.toBeInTheDocument()
  })

  it('should remove a game after confirming without reloading the list', async () => {
    const $playing = mockPlaying(true)
    await renderPage()

    await userEvent.click(
      within(getGameWidget('Minecraft')).getByTestId('playing-end-sessions'),
    )
    await userEvent.click(
      await screen.findByRole('button', {
        name: 'pages.gaming.playing.endSessions',
      }),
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
      within(getGameWidget('Minecraft')).getByTestId('playing-end-sessions'),
    )
    await userEvent.click(
      await screen.findByRole('button', {
        name: 'pages.gaming.playing.endSessions',
      }),
    )

    expect($playing.apiDelete).toHaveBeenCalledExactlyOnceWith('minecraft')
    expect(screen.getByText('Minecraft')).toBeInTheDocument()
  })

  it.each([
    [false, 0],
    [true, 3],
  ])(
    'should render an end button per player when allowed to remove a machine is %s',
    async (isAllowedToDeleteMachine, amount) => {
      mockPlaying(false, isAllowedToDeleteMachine)

      await renderPage()

      expect(
        screen.queryAllByRole('button', {
          name: /^pages\.gaming\.playing\.endSessionOf/,
        }),
      ).toHaveLength(amount)
    },
  )

  it('should remove one machine after confirming and keep the other players', async () => {
    const $playing = mockPlaying(false, true)
    await renderPage()

    await userEvent.click(
      screen.getByRole('button', {
        name: 'pages.gaming.playing.endSessionOf(Alice)',
      }),
    )
    expect(
      await screen.findByText('pages.gaming.playing.endSessionText'),
    ).toBeInTheDocument()
    expect(useI18n().t).toHaveBeenCalledWith(
      'pages.gaming.playing.endSessionText',
      { name: 'Alice' },
    )
    await userEvent.click(
      await screen.findByRole('button', {
        name: 'pages.gaming.playing.endSession',
      }),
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
        name: 'pages.gaming.playing.endSessionOf(Carol)',
      }),
    )
    await userEvent.click(
      await screen.findByRole('button', {
        name: 'pages.gaming.playing.endSession',
      }),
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
        name: 'pages.gaming.playing.endSessionOf(Alice)',
      }),
    )
    await userEvent.click(
      await screen.findByRole('button', {
        name: 'pages.gaming.playing.endSession',
      }),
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
        name: 'pages.gaming.playing.endSessionOf(Alice)',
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
        players: [
          { name: 'Bob', id: 2, userId: null, isLinked: true, startedAt },
        ],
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

  it("should show since when each player plays, in the party's time zone", async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-15T20:00:00.000Z'))
    mockPlaying()
    await renderPage()

    const since = within(getGameWidget('Minecraft')).getByTestId(
      'playing-since',
    )
    expect(since).toHaveTextContent('pages.gaming.playing.since(19:30)')
    expect(since).toHaveAttribute('datetime', startedAt)
  })

  // a session a crashed PC left open yesterday must not look like one of tonight
  it('should name the day of a start that is not today', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-17T10:00:00.000Z'))
    mockPlaying()
    await renderPage()

    expect(
      within(getGameWidget('Minecraft')).getByTestId('playing-since'),
    ).toHaveTextContent(
      /^pages\.gaming\.playing\.since\(weekDayShort 2026-12-15T18:30:00\.000Z 19:30\)$/,
    )
  })

  it("should fill the chip of the user's own player only", async () => {
    mockPlaying()
    useUser().user.value.userId = 5
    await renderPage()

    const chips = screen.getAllByTestId('playing-player')
    const own = chips.filter((chip) => chip.hasAttribute('data-own'))
    expect(own).toHaveLength(1)
    expect(own[0]).toHaveTextContent('Alice')
    expect(own[0]).toHaveClass('v-chip--variant-flat')
  })

  it.each([
    [{ isAllowedToClaim: true }, 1],
    [{}, 0],
  ])(
    'should mark the chips that open a menu with %j',
    async (permissions, amount) => {
      mockPlaying(false, false, permissions)
      useUser().user.value.userId = 5
      await renderPage()

      // with the claim, Bob's chip (unlinked) and Alice's (the own one) open a menu, Carol's doesn't
      expect(screen.queryAllByTestId('playing-player-menu-icon')).toHaveLength(
        amount * 2,
      )
    },
  )

  it('should point a user who may claim and has no player to the claim', async () => {
    mockPlaying(false, false, { isAllowedToClaim: true })
    useUser().user.value.userId = 7
    await renderPage()

    expect(screen.getByTestId('playing-claim-hint')).toHaveTextContent(
      'pages.gaming.playing.claimHint',
    )
  })

  it.each([
    ['who has a player', { isAllowedToClaim: true }, 5, undefined],
    ['who may not claim', {}, 7, undefined],
    ['in the preview of the home page', { isAllowedToClaim: true }, 7, 2],
  ])(
    'should give no claim hint to a user %s',
    async (_case, permissions, userId, maxEntries) => {
      mockPlaying(false, false, permissions)
      useUser().user.value.userId = userId
      await renderPage({ maxEntries })

      expect(screen.queryByTestId('playing-claim-hint')).not.toBeInTheDocument()
    },
  )
})

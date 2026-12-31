// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { computed, defineComponent, h } from 'vue'
import { screen, within } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { type GamesListPayloadSchema } from '@repo/shared/src/api/gaming/playing/gamesList.schema'
import { renderAsyncComponent } from '~~/tests/utils/renderComponent'
import { flushPromises } from '@vue/test-utils'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { publishLiveUpdate } from '~~/tests/utils/liveUpdates'
import usePlaying from '~/composables/pages/gaming/usePlaying'
import pollInterval from '~/utils/pollInterval'
import PagePlaying from './PagePlaying.vue'

vi.mock('~/composables/pages/gaming/usePlaying', () => ({ default: vi.fn() }))

const playing: GamesListPayloadSchema = [
  {
    gameName: 'Counter-Strike 2',
    gamedigId: 'counterstrike2',
    etiGameId: 'cs2',
    playerAmount: 2,
    players: ['Alice', 'Bob'],
  },
  {
    gameName: 'Minecraft',
    gamedigId: null,
    etiGameId: 'minecraft',
    playerAmount: 1,
    players: ['Carol'],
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

const mockPlaying = (isAllowedToDelete = false) => {
  const $playing = {
    apiList: vi.fn().mockResolvedValue(playing),
    apiDelete: vi.fn().mockResolvedValue({ etiGameId: 'minecraft' }),
    isAllowedToDelete: computed(() => isAllowedToDelete),
  }
  vi.mocked(usePlaying).mockReturnValue($playing)
  return $playing
}

const renderPage = (props: InstanceType<typeof PagePlaying>['$props'] = {}) => {
  return renderAsyncComponent(PagePlaying, {
    props,
    global: {
      stubs: { ImageWithFallback },
      // shows the number a pluralized translation is chosen by
      mocks: {
        $t: (key: string, plural?: number) =>
          plural === undefined ? key : `${key}(${plural})`,
      },
    },
  })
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
        players: ['Dave'],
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
        players: ['Dave'],
      },
    ])

    publishLiveUpdate(LiveUpdateTopic.PLAYING)
    await flushPromises()

    expect($playing.apiList).toHaveBeenCalledTimes(2)
    expect(screen.getByText('Terraria')).toBeInTheDocument()
    expect(screen.queryByText('Minecraft')).not.toBeInTheDocument()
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
})

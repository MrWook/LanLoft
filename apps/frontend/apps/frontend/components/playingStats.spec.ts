// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { computed, defineComponent, h } from 'vue'
import { screen } from '@testing-library/vue'
import { type GamesListPayloadSchema } from '@repo/shared/src/api/gaming/playing/gamesList.schema'
import { renderAsyncComponent } from '~~/tests/utils/renderComponent'
import usePlaying from '~/composables/pages/gaming/usePlaying'
import pollInterval from '~/utils/pollInterval'
import PlayingStats from './playingStats.vue'

vi.mock('~/composables/pages/gaming/usePlaying', () => ({ default: vi.fn() }))

const playing: GamesListPayloadSchema = [
  {
    gameName: 'Counter-Strike 2',
    gamedigId: 'counterstrike2',
    etiGameId: 'cs2',
    playerAmount: 3,
    players: ['Alice', 'Bob', 'Carol'],
  },
  {
    gameName: 'Minecraft',
    gamedigId: null,
    etiGameId: 'minecraft',
    playerAmount: 1,
    players: ['Dave'],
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

const mockPlaying = () => {
  const $playing = {
    apiList: vi.fn().mockResolvedValue(playing),
    apiDelete: vi.fn(),
    isAllowedToDelete: computed(() => false),
  }
  vi.mocked(usePlaying).mockReturnValue($playing)
  return $playing
}

const renderStats = (
  props: InstanceType<typeof PlayingStats>['$props'] = {},
) => {
  return renderAsyncComponent(PlayingStats, {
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

const getGameRow = (gameName: string) => {
  return screen.getByText(gameName).closest<HTMLElement>('.game-row')!
}

describe('playingStats', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('should render the played games with their player amount', async () => {
    mockPlaying()

    await renderStats()

    expect(screen.getByText('pages.playing.header')).toBeInTheDocument()
    expect(getGameRow('Counter-Strike 2')).toHaveTextContent(
      'pages.gaming.playing.players(3)',
    )
    expect(getGameRow('Minecraft')).toHaveTextContent(
      'pages.gaming.playing.players(1)',
    )
  })

  it('should render the eti image of each game', async () => {
    mockPlaying()

    await renderStats()

    expect(screen.getByRole('img', { name: 'Minecraft' })).toHaveAttribute(
      'src',
      'http://localhost:3000/public/images/eti/minecraft.webp',
    )
  })

  it.each([
    ['Counter-Strike 2', '75'],
    ['Minecraft', '25'],
  ])(
    'should fill the bar of %s with its share of all players',
    async (gameName, share) => {
      mockPlaying()

      await renderStats()

      expect(
        getGameRow(gameName).querySelector('[role="progressbar"]'),
      ).toHaveAttribute('aria-valuenow', share)
    },
  )

  it.each([[[]], [null]])(
    'should render a hint when the game list is %j',
    async (list) => {
      const $playing = mockPlaying()
      $playing.apiList.mockResolvedValue(list)

      await renderStats()

      expect(
        screen.getByText('pages.gaming.playing.noGames'),
      ).toBeInTheDocument()
    },
  )

  it('should not render the hint while games are played', async () => {
    mockPlaying()

    await renderStats()

    expect(
      screen.queryByText('pages.gaming.playing.noGames'),
    ).not.toBeInTheDocument()
  })

  it('should link to all games when a link is given', async () => {
    mockPlaying()

    await renderStats({ showMoreLink: '/gaming/playing' })

    expect(screen.getByText('showMore')).toBeInTheDocument()
  })

  it('should reload the games every poll interval', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const $playing = mockPlaying()
    await renderStats()
    $playing.apiList.mockResolvedValue([
      { ...playing[0], playerAmount: 1, players: ['Alice'] },
      { ...playing[1], playerAmount: 3, players: ['Bob', 'Carol', 'Dave'] },
    ])

    await vi.advanceTimersByTimeAsync(pollInterval)

    expect($playing.apiList).toHaveBeenCalledTimes(2)
    expect(getGameRow('Counter-Strike 2')).toHaveTextContent(
      'pages.gaming.playing.players(1)',
    )
    expect(getGameRow('Minecraft')).toHaveTextContent(
      'pages.gaming.playing.players(3)',
    )
    expect(
      getGameRow('Minecraft').querySelector('[role="progressbar"]'),
    ).toHaveAttribute('aria-valuenow', '75')
  })

  it('should stop reloading once unmounted', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const $playing = mockPlaying()
    const view = await renderStats()

    view.unmount()
    await vi.advanceTimersByTimeAsync(pollInterval * 3)

    expect($playing.apiList).toHaveBeenCalledTimes(1)
  })
})

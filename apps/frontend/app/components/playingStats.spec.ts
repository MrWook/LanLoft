// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { computed, defineComponent, h, type Ref } from 'vue'
import { screen } from '@testing-library/vue'
import type { GamesListPayloadSchema } from '@repo/shared/src/api/gaming/playing/gamesList.schema'
import { renderAsyncComponent } from '~~/tests/utils/renderComponent'
import { flushPromises } from '@vue/test-utils'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { publishLiveUpdate } from '~~/tests/utils/liveUpdates'
import usePlaying from '~/composables/pages/gaming/usePlaying'
import pollInterval from '~/utils/pollInterval'
import PlayingStats from './playingStats.vue'

vi.mock('~/composables/pages/gaming/usePlaying', () => ({ default: vi.fn() }))

// the start of the sessions, which the stats don't read
const startedAt = '2026-12-15T18:30:00.000Z'

const playing: GamesListPayloadSchema = [
  {
    gameName: 'Counter-Strike 2',
    gamedigId: 'counterstrike2',
    etiGameId: 'cs2',
    playerAmount: 3,
    players: [
      { name: 'Alice', id: 1, userId: null, isLinked: false, startedAt },
      { name: 'Bob', id: 2, userId: null, isLinked: false, startedAt },
      { name: 'Carol', id: 3, userId: null, isLinked: false, startedAt },
    ],
  },
  {
    gameName: 'Minecraft',
    gamedigId: null,
    etiGameId: 'minecraft',
    playerAmount: 1,
    players: [
      { name: 'Dave', id: 4, userId: null, isLinked: false, startedAt },
    ],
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
    apiDeleteMachine: vi.fn(),
    isAllowedToDelete: computed(() => false),
    isAllowedToDeleteMachine: computed(() => false),
    apiClaim: vi.fn(),
    apiUnclaim: vi.fn(),
    apiSetLink: vi.fn(),
    apiLinkCandidates: vi.fn(),
    isAllowedToClaim: computed(() => false),
    isAllowedToEditLink: computed(() => false),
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
      // shows the number a pluralized translation is chosen by, or the values put into it
      mocks: {
        $t: (key: string, param?: number | Record<string, unknown>) => {
          if (param === undefined) {
            return key
          }
          const values =
            typeof param === 'number' ? param : Object.values(param).join()
          return `${key}(${values})`
        },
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

  it('should only render the first games when maxEntries is set, with their share of all players', async () => {
    mockPlaying()

    await renderStats({ maxEntries: 1 })

    expect(screen.queryByText('Minecraft')).not.toBeInTheDocument()
    expect(
      getGameRow('Counter-Strike 2').querySelector('[role="progressbar"]'),
    ).toHaveAttribute('aria-valuenow', '75')
  })

  it('should keep only the shown games without their players in the payload', async () => {
    mockPlaying()

    await renderStats({ maxEntries: 1 })

    const call = vi.mocked(useAsyncData).mock
    expect(call.calls[0][0]).toBe('playing-stats')
    const { data } = (await call.results[0].value) as { data: Ref<unknown> }
    expect(data.value).toEqual({
      games: [
        { gameName: 'Counter-Strike 2', etiGameId: 'cs2', playerAmount: 3 },
      ],
      totalPlayers: 4,
    })
  })

  it('should name the share of all players next to the bar and on it', async () => {
    mockPlaying()

    await renderStats()

    const row = getGameRow('Counter-Strike 2')
    expect(row.querySelector('[data-testid="player-share"]')).toHaveTextContent(
      'pages.gaming.playing.sharePercent(75)',
    )
    expect(row.querySelector('[role="progressbar"]')).toHaveAttribute(
      'aria-label',
      'pages.gaming.playing.share(75)',
    )
  })

  it('should round the share to whole percent', async () => {
    const $playing = mockPlaying()
    $playing.apiList.mockResolvedValue([
      playing[0],
      { ...playing[1], playerAmount: 6 },
    ])

    await renderStats()

    expect(
      getGameRow('Counter-Strike 2').querySelector('[role="progressbar"]'),
    ).toHaveAttribute('aria-valuenow', '33')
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

  it('should reload the games every poll interval while the live updates are down', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const $playing = mockPlaying()
    await renderStats()
    $playing.apiList.mockResolvedValue([
      {
        ...playing[0],
        playerAmount: 1,
        players: [
          { name: 'Alice', id: 1, userId: null, isLinked: false, startedAt },
        ],
      },
      {
        ...playing[1],
        playerAmount: 3,
        players: [
          { name: 'Bob', id: 2, userId: null, isLinked: false, startedAt },
          { name: 'Carol', id: 3, userId: null, isLinked: false, startedAt },
          { name: 'Dave', id: 4, userId: null, isLinked: false, startedAt },
        ],
      },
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

  it('should reload the games on a live update', async () => {
    const $playing = mockPlaying()
    await renderStats()
    $playing.apiList.mockResolvedValue([
      {
        ...playing[0],
        playerAmount: 1,
        players: [
          { name: 'Alice', id: 1, userId: null, isLinked: false, startedAt },
        ],
      },
      {
        ...playing[1],
        playerAmount: 3,
        players: [
          { name: 'Bob', id: 2, userId: null, isLinked: false, startedAt },
          { name: 'Carol', id: 3, userId: null, isLinked: false, startedAt },
          { name: 'Dave', id: 4, userId: null, isLinked: false, startedAt },
        ],
      },
    ])

    publishLiveUpdate(LiveUpdateTopic.PLAYING)
    await flushPromises()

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

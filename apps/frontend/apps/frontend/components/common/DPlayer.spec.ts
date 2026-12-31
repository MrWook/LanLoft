// @vitest-environment jsdom
import { nextTick } from 'vue'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import DPlayer from 'dplayer'
import flvjs from 'flv.js'
import renderComponent from '~~/tests/utils/renderComponent'
import Player from './DPlayer.vue'

vi.mock('dplayer', () => ({
  default: vi.fn(),
}))
vi.mock('flv.js', () => ({
  default: { isSupported: () => true },
}))

const options = {
  theme: '#b7daff',
  live: true,
  video: {
    url: 'http://stream.lan/live.flv',
    type: 'flv',
    autoplay: true,
  },
}

// The handlers the component registered on the player, by event name
let handlers: Map<string, () => void>

const renderPlayer = async () => {
  const view = renderComponent(Player, { props: { options } })
  // The player is created once its element exists
  await nextTick()
  return view
}

describe('DPlayer', () => {
  beforeEach(() => {
    handlers = new Map()
    vi.mocked(DPlayer).mockImplementation(function () {
      return {
        // DPlayer lists its event names by type next to the registered handlers
        events: {
          events: { play: [] },
          videoEvents: ['play', 'pause'],
          playerEvents: ['ended'],
        },
        on: (name: string, handler: () => void) => {
          handlers.set(name, handler)
        },
      } as never
    })
  })

  it('should create the player with the options in its element', async () => {
    const view = await renderPlayer()

    expect(DPlayer).toHaveBeenCalledExactlyOnceWith({
      ...options,
      container: view.container.querySelector('.dplayer'),
    })
  })

  it('should provide flv.js to the player', async () => {
    await renderPlayer()

    expect((window as unknown as { flvjs: unknown }).flvjs).toBe(flvjs)
  })

  it('should listen to the events of every event type', async () => {
    await renderPlayer()

    expect([...handlers.keys()]).toEqual(['play', 'pause', 'ended'])
  })

  it.each(['play', 'pause', 'ended'])(
    'should emit the %s event of the player',
    async (event) => {
      const view = await renderPlayer()

      handlers.get(event)!()

      expect(view.emitted()).toHaveProperty(event, [[]])
    },
  )
})

// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { defineComponent } from 'vue'
import renderComponent from '~~/tests/utils/renderComponent'
import ScreenLivestream from './ScreenLivestream.vue'

// the player has its own spec, flv.js is not loaded here
vi.mock('flv.js', () => ({ default: {} }))

describe('screen livestream', () => {
  it('should play the stream of the url muted and autoplaying', () => {
    renderComponent(ScreenLivestream, {
      props: { url: 'http://stream.lan/live/lanloft.flv' },
      global: { stubs: { LivestreamPlayer: true } },
    })

    const player = document.querySelector('livestream-player-stub')!
    expect(player).toHaveAttribute('url', 'http://stream.lan/live/lanloft.flv')
    expect(player).toHaveAttribute('autoplay', 'true')
  })

  it('should tell the page when the stream is offline', () => {
    const LivestreamPlayer = defineComponent({
      emits: ['offline'],
      mounted() {
        this.$emit('offline')
      },
      render: () => null,
    })
    const view = renderComponent(ScreenLivestream, {
      props: { url: 'http://stream.lan/live/lanloft.flv' },
      global: { stubs: { LivestreamPlayer } },
    })

    expect(view.emitted('offline')).toHaveLength(1)
  })
})

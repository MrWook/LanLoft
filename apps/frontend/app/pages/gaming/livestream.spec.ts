// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { screen } from '@testing-library/vue'
import renderComponent from '~~/tests/utils/renderComponent'
import useSettings from '~/composables/useSettings'
import Livestream from './livestream.vue'

// LivestreamPlayer plays the stream and is covered by its own spec
const renderPage = (livestreamUrl: string) => {
  useSettings().settings.value.config.livestreamUrl = livestreamUrl
  return renderComponent(Livestream, {
    global: { stubs: { LivestreamPlayer: true } },
  })
}

describe('livestream page', () => {
  it('should set the page title', () => {
    renderPage('')

    expect(useHead).toHaveBeenCalledWith({ title: 'menu.gaming.livestream' })
  })

  it('should head the page like the other pages', () => {
    renderPage('')

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      'pages.livestream.header',
    )
  })

  it('should play the stream of the settings', () => {
    const view = renderPage('http://stream.lan/live/lanloft.flv')

    const player = view.container.querySelector('livestream-player-stub')
    expect(player).toHaveAttribute('url', 'http://stream.lan/live/lanloft.flv')
    expect(screen.queryByText('pages.livestream.noLivestream')).toBeNull()
  })

  it('should say so while there is no stream', () => {
    const view = renderPage('')

    expect(
      screen.getByText('pages.livestream.noLivestream'),
    ).toBeInTheDocument()
    expect(view.container.querySelector('livestream-player-stub')).toBeNull()
  })
})

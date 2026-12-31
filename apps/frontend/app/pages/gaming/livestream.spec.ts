// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest'
import { screen } from '@testing-library/vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import renderComponent from '~~/tests/utils/renderComponent'
import grantPermissions from '~~/tests/utils/grantPermissions'
import useSettings from '~/composables/useSettings'
import Livestream from './livestream.vue'
import { pageTitle } from '~~/tests/utils/pageTitle'

// LivestreamPlayer plays the stream and is covered by its own spec. The link to the settings has no href without a
// router.
const renderPage = (livestreamUrl: string) => {
  useSettings().settings.value.config.livestreamUrl = livestreamUrl
  return renderComponent(Livestream, {
    global: {
      stubs: { LivestreamPlayer: true },
      plugins: [
        createRouter({
          history: createMemoryHistory(),
          routes: [{ path: '/:path(.*)*', component: { render: () => null } }],
        }),
      ],
    },
  })
}

describe('livestream page', () => {
  beforeEach(() => {
    grantPermissions()
  })

  it('should set the page title', () => {
    renderPage('')

    expect(pageTitle()).toBe('menu.gaming.livestream')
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

  it('should show the one who can set the stream the way to the settings', () => {
    grantPermissions('settingsEdit')
    renderPage('')

    expect(screen.getByTestId('livestream-settings-link')).toHaveAttribute(
      'href',
      '/admin/settings?tab=general',
    )
  })

  it('should show an attendee no way to the settings', () => {
    renderPage('')

    expect(screen.queryByTestId('livestream-settings-link')).toBeNull()
  })
})

// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import renderComponent from '~~/tests/utils/renderComponent'
import Playing from './playing.vue'

// PagePlaying loads its own data and is covered by its own spec
const renderPage = () =>
  renderComponent(Playing, { global: { stubs: { PagePlaying: true } } })

describe('playing page', () => {
  it('should set the page title', () => {
    renderPage()

    expect(useHead).toHaveBeenCalledWith({ title: 'menu.gaming.playing' })
  })

  it('should show the who is playing what page', () => {
    const view = renderPage()

    expect(view.container.querySelector('page-playing-stub')).not.toBeNull()
  })
})

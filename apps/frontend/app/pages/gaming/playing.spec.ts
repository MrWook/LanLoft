// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import renderComponent from '~~/tests/utils/renderComponent'
import Playing from './playing.vue'
import { pageTitle } from '~~/tests/utils/pageTitle'

// PagePlaying loads its own data and is covered by its own spec
const renderPage = () =>
  renderComponent(Playing, { global: { stubs: { PagePlaying: true } } })

describe('playing page', () => {
  it('should set the page title', () => {
    renderPage()

    expect(pageTitle()).toBe('menu.gaming.playing')
  })

  it('should name the page in the language switched to', () => {
    const i18n = useI18n()
    vi.spyOn(i18n, 't').mockImplementation(
      (key) => `${i18n.locale.value}:${String(key)}`,
    )
    renderPage()

    i18n.locale.value = 'en'

    expect(pageTitle()).toBe('en:menu.gaming.playing')
  })

  it('should show the who is playing what page', () => {
    const view = renderPage()

    expect(view.container.querySelector('page-playing-stub')).not.toBeNull()
  })
})

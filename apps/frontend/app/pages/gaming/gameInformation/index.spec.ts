// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import renderComponent from '~~/tests/utils/renderComponent'
import GameInformation from './index.vue'
import { pageTitle } from '~~/tests/utils/pageTitle'

// PageGameInformation loads its own data and is covered by its own spec
const renderPage = () =>
  renderComponent(GameInformation, {
    global: { stubs: { PageGameInformation: true } },
  })

describe('game information page', () => {
  it('should set the page title', () => {
    renderPage()

    expect(pageTitle()).toBe('menu.gaming.gameInformation')
  })

  it('should show the game information page', () => {
    const view = renderPage()

    expect(
      view.container.querySelector('page-game-information-stub'),
    ).not.toBeNull()
  })
})

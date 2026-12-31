// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import renderComponent from '~~/tests/utils/renderComponent'
import Server from './server.vue'
import { pageTitle } from '~~/tests/utils/pageTitle'

// PageServer loads its own data and is covered by its own spec
const renderPage = () =>
  renderComponent(Server, { global: { stubs: { PageServer: true } } })

describe('server page', () => {
  it('should set the page title', () => {
    renderPage()

    expect(pageTitle()).toBe('menu.gaming.server')
  })

  it('should show the game servers page', () => {
    const view = renderPage()

    expect(view.container.querySelector('page-server-stub')).not.toBeNull()
  })
})

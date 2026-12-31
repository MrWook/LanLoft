// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import renderComponent from '~~/tests/utils/renderComponent'
import Rules from './rules.vue'
import { pageTitle } from '~~/tests/utils/pageTitle'

// PageRules loads its own data and is covered by its own spec
const renderPage = () =>
  renderComponent(Rules, { global: { stubs: { PageRules: true } } })

describe('rules page', () => {
  it('should set the page title', () => {
    renderPage()

    expect(pageTitle()).toBe('menu.general.rules')
  })

  it('should show the rules page', () => {
    const view = renderPage()

    expect(view.container.querySelector('page-rules-stub')).not.toBeNull()
  })
})

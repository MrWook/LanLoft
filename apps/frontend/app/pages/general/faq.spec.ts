// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import renderComponent from '~~/tests/utils/renderComponent'
import Faq from './faq.vue'
import { pageTitle } from '~~/tests/utils/pageTitle'

// PageFaq loads its own data and is covered by its own spec
const renderPage = () =>
  renderComponent(Faq, { global: { stubs: { PageFaq: true } } })

describe('faq page', () => {
  it('should set the page title', () => {
    renderPage()

    expect(pageTitle()).toBe('menu.general.faq')
  })

  it('should show the faq page', () => {
    const view = renderPage()

    expect(view.container.querySelector('page-faq-stub')).not.toBeNull()
  })
})

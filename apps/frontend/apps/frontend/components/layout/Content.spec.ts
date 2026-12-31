// @vitest-environment jsdom
import { h } from 'vue'
import { describe, expect, it } from 'vitest'
import { screen, within } from '@testing-library/vue'
import { VLayout } from 'vuetify/components'
import renderComponent from '~~/tests/utils/renderComponent'
import Content from './Content.vue'

describe('Content', () => {
  it('should show the page as main content', () => {
    // VMain only renders inside a Vuetify layout
    renderComponent(VLayout, {
      slots: {
        default: () => h(Content, null, () => h('p', 'page content')),
      },
    })

    const content = screen.getByRole('main')
    expect(content).toHaveAttribute('data-testid', 'layout-content')
    expect(within(content).getByText('page content')).toBeInTheDocument()
  })
})

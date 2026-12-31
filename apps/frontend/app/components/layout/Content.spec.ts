// @vitest-environment jsdom
import { defineComponent, h } from 'vue'
import { describe, expect, it } from 'vitest'
import { screen, within } from '@testing-library/vue'
import { VLayout } from 'vuetify/components'
import renderComponent from '~~/tests/utils/renderComponent'
import Content from './Content.vue'

// The strip has its own spec and brings the announcements along
const AnnouncementStrip = defineComponent({
  setup: () => () => h('div', { 'data-testid': 'announcement-strip' }),
})

const renderContent = () => {
  // VMain only renders inside a Vuetify layout
  return renderComponent(VLayout, {
    slots: {
      default: () => h(Content, null, () => h('p', 'page content')),
    },
    global: { stubs: { AnnouncementStrip } },
  })
}

describe('Content', () => {
  it('should show the page as main content', () => {
    renderContent()

    const content = screen.getByRole('main')
    expect(content).toHaveAttribute('data-testid', 'layout-content')
    expect(within(content).getByText('page content')).toBeInTheDocument()
  })

  it('should show the announcement strip above the page', () => {
    renderContent()

    const content = screen.getByTestId('layout-content')
    const strip = within(content).getByTestId('announcement-strip')
    const page = within(content).getByText('page content')
    expect(strip.compareDocumentPosition(page)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    )
  })
})

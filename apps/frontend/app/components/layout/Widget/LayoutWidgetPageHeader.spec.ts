// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { screen } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { createMemoryHistory, createRouter } from 'vue-router'
import renderComponent from '~~/tests/utils/renderComponent'
import LayoutWidgetPageHeader from './LayoutWidgetPageHeader.vue'

describe('LayoutWidgetPageHeader', () => {
  it('should use the page header translation as title', () => {
    renderComponent(LayoutWidgetPageHeader, { props: { name: 'rules' } })

    expect(screen.getByTestId('page-header-title')).toHaveTextContent(
      'pages.rules.header',
    )
  })

  it('should prefer the given title over the page header translation', () => {
    renderComponent(LayoutWidgetPageHeader, {
      props: { name: 'rules', title: 'House rules' },
    })

    expect(screen.getByTestId('page-header-title')).toHaveTextContent(
      'House rules',
    )
  })

  it.each([
    ['', 1],
    ['/general/rules', 2],
  ])(
    'should make the title a heading of the level that fits a show more link of "%s": %i',
    (showMoreLink, level) => {
      renderComponent(LayoutWidgetPageHeader, {
        props: { name: 'rules', showMoreLink },
      })

      expect(screen.getByRole('heading', { level })).toHaveTextContent(
        'pages.rules.header',
      )
    },
  )

  it('should head a section with an h2 when isSection is set', () => {
    renderComponent(LayoutWidgetPageHeader, {
      props: { name: 'announcements', isSection: true },
    })

    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent(
      'pages.announcements.header',
    )
    expect(screen.queryByRole('heading', { level: 1 })).not.toBeInTheDocument()
  })

  it('should hide the content without header content', () => {
    renderComponent(LayoutWidgetPageHeader, { props: { name: 'rules' } })

    expect(screen.queryByTestId('page-header-content')).not.toBeInTheDocument()
  })

  it('should show the header content', () => {
    renderComponent(LayoutWidgetPageHeader, {
      props: { name: 'rules', headerContent: 'Be nice to each other' },
    })

    expect(screen.getByTestId('page-header-content')).toHaveTextContent(
      'Be nice to each other',
    )
  })

  it.each([
    [false, false, false],
    [false, true, false],
    [true, false, true],
    [true, true, false],
  ])(
    'should show the add button for allowed %s and disableCta %s: %s',
    (allowed, disableCta, isShown) => {
      renderComponent(LayoutWidgetPageHeader, {
        props: { name: 'rules', allowed, disableCta },
      })

      expect(Boolean(screen.queryByTestId('dialog-open-add'))).toBe(isShown)
    },
  )

  it('should emit add when the add button is clicked', async () => {
    const view = renderComponent(LayoutWidgetPageHeader, {
      props: { name: 'rules', allowed: true },
    })

    await userEvent.click(screen.getByTestId('dialog-open-add'))

    expect(view.emitted('add')).toHaveLength(1)
  })

  it('should hide the show more button without a link', () => {
    renderComponent(LayoutWidgetPageHeader, { props: { name: 'rules' } })

    expect(screen.queryByText('showMore')).not.toBeInTheDocument()
  })

  it('should link the show more button to the given page, named after it', () => {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/:path(.*)*', component: { render: () => null } }],
    })

    renderComponent(LayoutWidgetPageHeader, {
      props: { name: 'rules', showMoreLink: '/general/rules' },
      global: { plugins: [router] },
    })

    expect(
      screen.getByRole('link', { name: 'showMore: pages.rules.header' }),
    ).toHaveAttribute('href', '/general/rules')
  })

  it('should show the actions slot in the header', () => {
    renderComponent(LayoutWidgetPageHeader, {
      props: { name: 'rules' },
      slots: { actions: '<button>Export</button>' },
    })

    expect(screen.getByRole('button', { name: 'Export' })).toBeInTheDocument()
  })

  it('should show the prepend slot in front of the title', () => {
    renderComponent(LayoutWidgetPageHeader, {
      props: { name: 'rules' },
      slots: { prepend: '<button>Back</button>' },
    })

    const back = screen.getByRole('button', { name: 'Back' })
    expect(
      back.compareDocumentPosition(screen.getByTestId('page-header-title')),
    ).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
  })
})

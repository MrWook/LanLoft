// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { screen } from '@testing-library/vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import renderComponent from '~~/tests/utils/renderComponent'
import LayoutWidget from './LayoutWidget.vue'

describe('LayoutWidget', () => {
  it('should show the title in the header', () => {
    renderComponent(LayoutWidget, { props: { title: 'Games' } })

    expect(screen.getByTestId('widget-header-text')).toHaveTextContent('Games')
  })

  it('should mark the title as a section heading', () => {
    renderComponent(LayoutWidget, { props: { title: 'Games' } })

    expect(
      screen.getByRole('heading', { level: 2, name: 'Games' }),
    ).toBeInTheDocument()
  })

  it('should show the title prepend slot in front of the title', () => {
    renderComponent(LayoutWidget, {
      props: { title: 'Games' },
      slots: { 'widget-title-prepend': '<span>status</span>' },
    })

    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent(
      /^status\s*Games$/,
    )
  })

  it('should show the content slot', () => {
    renderComponent(LayoutWidget, {
      slots: { 'widget-content': 'Some content' },
    })

    expect(screen.getByTestId('widget-content')).toHaveTextContent(
      'Some content',
    )
  })

  it.each([
    [true, true, false, ['widget-header', 'widget-divider', 'widget-content']],
    [false, true, false, ['widget-content']],
    [true, false, false, ['widget-header']],
    [
      true,
      true,
      true,
      [
        'widget-header',
        'widget-divider',
        'widget-content',
        'widget-divider-actions',
        'widget-content-action',
      ],
    ],
    [true, false, true, ['widget-header', 'widget-content-action']],
    [false, false, false, []],
  ])(
    'should show the right sections for enableHeader %s, enableContent %s and enableContentActions %s',
    (enableHeader, enableContent, enableContentActions, sections) => {
      renderComponent(LayoutWidget, {
        props: { enableHeader, enableContent, enableContentActions },
      })

      const shownSections = [
        'widget-header',
        'widget-divider',
        'widget-content',
        'widget-divider-actions',
        'widget-content-action',
      ].filter((testId) => screen.queryByTestId(testId))
      expect(shownSections).toEqual(sections)
    },
  )

  it('should hide the actions by default', () => {
    renderComponent(LayoutWidget, {
      slots: { 'widget-content-action': 'Save' },
    })

    expect(
      screen.queryByTestId('widget-content-action'),
    ).not.toBeInTheDocument()
  })

  it('should show the action slot when actions are enabled', () => {
    renderComponent(LayoutWidget, {
      props: { enableContentActions: true },
      slots: { 'widget-content-action': 'Save' },
    })

    expect(screen.getByTestId('widget-content-action')).toHaveTextContent(
      'Save',
    )
  })

  it('should replace the title with the header text slot', () => {
    renderComponent(LayoutWidget, {
      props: { title: 'Games' },
      slots: { 'widget-header-text': 'Custom header' },
    })

    expect(screen.queryByTestId('widget-header-text')).not.toBeInTheDocument()
    expect(screen.getByTestId('widget-header')).toHaveTextContent(
      'Custom header',
    )
  })

  it('should show the header action slot next to the title', () => {
    renderComponent(LayoutWidget, {
      props: { title: 'Games' },
      slots: { 'widget-header-action': 'Add' },
    })

    expect(screen.getByTestId('widget-header')).toHaveTextContent('GamesAdd')
  })

  it('should show no image without an image url', () => {
    renderComponent(LayoutWidget)

    expect(screen.queryByTestId('widget-image')).not.toBeInTheDocument()
  })

  it('should show the image of the given url', () => {
    renderComponent(LayoutWidget, { props: { image: '/images/game.png' } })

    expect(screen.getByTestId('widget-image')).toBeInTheDocument()
  })

  it.each([
    [undefined, 'elevation-2'],
    [0, 'elevation-0'],
    [8, 'elevation-8'],
  ])('should render elevation %s with the %s class', (elevation, className) => {
    renderComponent(LayoutWidget, { props: { elevation } })

    expect(screen.getByTestId('layout-widget')).toHaveClass(className)
  })

  it.each([
    [undefined, false],
    [false, false],
    [true, true],
  ])(
    'should let a long title wrap for wrapTitle %s: %s',
    (wrapTitle, isWrapping) => {
      renderComponent(LayoutWidget, { props: { title: 'Games', wrapTitle } })

      expect(
        screen
          .getByTestId('layout-widget')
          .classList.contains('widget--wrap-title'),
      ).toBe(isWrapping)
    },
  )

  it('should not be a link without a route', () => {
    renderComponent(LayoutWidget)

    expect(screen.getByTestId('layout-widget').tagName).toBe('DIV')
  })

  it('should link to the given route', () => {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/:path(.*)*', component: { render: () => null } }],
    })

    renderComponent(LayoutWidget, {
      props: { to: '/gaming/server' },
      global: { plugins: [router] },
    })

    expect(screen.getByTestId('layout-widget')).toHaveAttribute(
      'href',
      '/gaming/server',
    )
  })
})

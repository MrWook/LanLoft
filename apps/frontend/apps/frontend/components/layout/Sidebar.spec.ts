// @vitest-environment jsdom
import { h, type Plugin } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { createMemoryHistory, createRouter } from 'vue-router'
import { VLayout } from 'vuetify/components'
import pkg from '~~/package.json'
import renderComponent from '~~/tests/utils/renderComponent'
import Sidebar from './Sidebar.vue'

const menu = [
  { key: 'home', title: 'Home', props: { to: '/', prependIcon: 'mdi-home' } },
  {
    key: 'general',
    title: 'General',
    children: [
      { key: 'rules', title: 'Rules', props: { to: '/general/rules' } },
      { key: 'faq', title: 'FAQ', props: { to: '/general/faq' } },
    ],
  },
  {
    key: 'gaming',
    title: 'Gaming',
    children: [
      { key: 'server', title: 'Server', props: { to: '/gaming/server' } },
    ],
  },
]

// VNavigationDrawer only renders inside a Vuetify layout, so check emits with
// `onEventName: vi.fn()` props
const renderSidebar = (
  props: Record<string, unknown> = {},
  plugins: Plugin[] = [],
) => {
  return renderComponent(VLayout, {
    slots: { default: () => h(Sidebar, { modelValue: true, menu, ...props }) },
    global: { plugins },
  })
}

describe('Sidebar', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('should show the top level menu entries', () => {
    renderSidebar()

    expect(screen.getByText('Home')).toBeVisible()
    expect(screen.getByText('General')).toBeVisible()
    expect(screen.getByText('Gaming')).toBeVisible()
    expect(screen.getByText('Rules')).not.toBeVisible()
  })

  it('should link the menu entries to their pages', () => {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/:path(.*)*', component: { render: () => null } }],
    })

    renderSidebar({}, [router])

    expect(screen.getByText('Home').closest('a')).toHaveAttribute('href', '/')
    expect(screen.getByText('Rules').closest('a')).toHaveAttribute(
      'href',
      '/general/rules',
    )
  })

  it('should show the entries of a group once it is opened', async () => {
    renderSidebar()

    await userEvent.click(screen.getByText('General'))

    expect(screen.getByText('Rules')).toBeVisible()
    expect(screen.getByText('FAQ')).toBeVisible()
    expect(screen.getByText('Server')).not.toBeVisible()
  })

  it('should keep only one group open at a time', async () => {
    renderSidebar()

    await userEvent.click(screen.getByText('General'))
    await userEvent.click(screen.getByText('Gaming'))

    expect(screen.getByText('Server')).toBeVisible()
    expect(screen.getByText('Rules')).not.toBeVisible()
  })

  it('should show the author and the current year in the footer', () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2030-06-01'))

    renderSidebar()

    expect(screen.getByText(`${pkg.author} @ 2030`)).toBeInTheDocument()
  })

  it.each([
    [true, true],
    [false, false],
  ])('should be open for modelValue %s: %s', (modelValue, isOpen) => {
    renderSidebar({ modelValue })

    expect(
      screen
        .getByTestId('layout-sidebar')
        .classList.contains('v-navigation-drawer--active'),
    ).toBe(isOpen)
  })

  it('should emit update:modelValue false when the overlay next to the open drawer is clicked', async () => {
    const onUpdateModelValue = vi.fn()
    renderSidebar({ 'onUpdate:modelValue': onUpdateModelValue })

    // jsdom's viewport counts as mobile, so the drawer is temporary
    await userEvent.click(
      document.querySelector<HTMLElement>('.v-navigation-drawer__scrim')!,
    )

    expect(onUpdateModelValue).toHaveBeenCalledExactlyOnceWith(false)
  })
})

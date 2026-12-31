// @vitest-environment jsdom
import { h, nextTick, ref, type Plugin } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { createMemoryHistory, createRouter } from 'vue-router'
import { VLayout } from 'vuetify/components'
import pkg from '~~/package.json'
import renderComponent from '~~/tests/utils/renderComponent'
import type { MenuRoutes } from '~/composables/useSettings'
import usePendingSignUps from '~/composables/admin/usePendingSignUps'
import Sidebar from './Sidebar.vue'

vi.mock('~/composables/admin/usePendingSignUps', () => ({ default: vi.fn() }))

const pending = ref(0)

const menu: MenuRoutes[] = [
  {
    id: 1,
    key: 'timetable',
    title: 'Timetable',
    props: { to: '/timetable', prependIcon: 'mdi-clock' },
  },
  {
    id: 2,
    key: 'general',
    title: 'General',
    children: [
      { id: 3, key: 'rules', title: 'Rules', props: { to: '/general/rules' } },
      { id: 4, key: 'faq', title: 'FAQ', props: { to: '/general/faq' } },
    ],
  },
  {
    id: 5,
    key: 'gaming',
    title: 'Gaming',
    children: [
      {
        id: 6,
        key: 'server',
        title: 'Server',
        props: { to: '/gaming/server' },
      },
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
  beforeEach(() => {
    pending.value = 0
    vi.mocked(usePendingSignUps).mockReturnValue({ count: pending })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('should show the badge with the count on the users entry and hide it at 0', async () => {
    const usersMenu: MenuRoutes[] = [
      {
        id: 18,
        key: 'admin',
        title: 'Admin',
        children: [
          {
            id: 19,
            key: 'users',
            title: 'Users',
            props: { to: '/admin/users' },
          },
          {
            id: 20,
            key: 'games',
            title: 'Games',
            props: { to: '/admin/games' },
          },
        ],
      },
    ]
    pending.value = 3

    renderSidebar({ menu: usersMenu })

    const badge = screen.getByTestId('sidebar-pending-badge')
    expect(badge).toHaveTextContent('3')
    expect(screen.getByText('Users').closest('.v-list-item')).toContainElement(
      badge,
    )
    expect(screen.getAllByTestId('sidebar-pending-badge')).toHaveLength(1)

    pending.value = 0
    await nextTick()

    expect(
      screen.queryByTestId('sidebar-pending-badge'),
    ).not.toBeInTheDocument()
  })

  it('should show every page at once, under the heading of its group', () => {
    renderSidebar()

    expect(
      [...screen.getByRole('list').children].map((item) =>
        item.textContent?.trim(),
      ),
    ).toEqual([
      'home',
      'Timetable',
      'General',
      'Rules',
      'FAQ',
      'Gaming',
      'Server',
    ])
    expect(screen.getByText('Rules')).toBeVisible()
    expect(screen.getByText('Server')).toBeVisible()
  })

  it('should make the groups headings instead of links', () => {
    renderSidebar()

    expect(screen.getByText('General').closest('a')).toBeNull()
    expect(screen.getByText('General')).toHaveClass('v-list-subheader__text')
  })

  it('should link the menu entries to their pages', () => {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/:path(.*)*', component: { render: () => null } }],
    })

    renderSidebar({}, [router])

    expect(screen.getByText('home').closest('a')).toHaveAttribute('href', '/')
    expect(screen.getByText('Rules').closest('a')).toHaveAttribute(
      'href',
      '/general/rules',
    )
  })

  it('should show the author and the current year in the footer', () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2030-06-01'))

    renderSidebar()

    expect(screen.getByText(`© 2030 ${pkg.author}`)).toBeInTheDocument()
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

// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { h } from 'vue'
import { fireEvent, screen, waitFor, within } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import renderComponent from '~~/tests/utils/renderComponent'
import grantPermissions from '~~/tests/utils/grantPermissions'
import useSettings from '~/composables/useSettings'
import useUser from '~/composables/useUser'
import useApiCall from '~/composables/utils/useApiCall'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { publishLiveUpdate } from '~~/tests/utils/liveUpdates'
import reloadWhenServerIsBack from '~/utils/reloadWhenServerIsBack'
import DefaultLayout from './default.vue'
import setMenu from '~~/tests/utils/setMenu'

vi.mock('~/utils/getMenu')
vi.mock('~/composables/utils/useApiCall')
vi.mock('~/utils/reloadWhenServerIsBack')

const renderLayout = () => {
  return renderComponent(DefaultLayout, {
    slots: { default: () => h('p', 'page content') },
    global: {
      // The dialogs and the strip bring their own api calls and are covered by their own specs
      stubs: {
        DialogLogin: true,
        DialogFeedback: true,
        AnnouncementStrip: true,
      },
    },
  })
}

const isSidebarOpen = () => {
  return screen
    .getByTestId('layout-sidebar')
    .classList.contains('v-navigation-drawer--active')
}

const isSidebarBesideContent = () => {
  return !screen
    .getByTestId('layout-sidebar')
    .classList.contains('v-navigation-drawer--temporary')
}

// jsdom's window is 1024px wide, below Vuetify's lg breakpoint (1145px) where
// the sidebar moves next to the content
const jsdomWidth = window.innerWidth
const setWindowWidth = (width: number) => {
  Object.defineProperty(window, 'innerWidth', {
    value: width,
    configurable: true,
  })
}
const resizeWindow = async (width: number) => {
  setWindowWidth(width)
  await fireEvent(window, new Event('resize'))
}

describe('default layout', () => {
  it('should wait for the server and reload when a restore restarts it', () => {
    renderLayout()
    expect(reloadWhenServerIsBack).not.toHaveBeenCalled()

    publishLiveUpdate(LiveUpdateTopic.SERVER_RESTART)

    expect(reloadWhenServerIsBack).toHaveBeenCalledOnce()
  })

  afterEach(() => {
    setWindowWidth(jsdomWidth)
  })

  it('should offer a skip link to the content as the first stop of the keyboard', async () => {
    renderLayout()

    await userEvent.tab()

    const link = screen.getByTestId('skip-link')
    expect(link).toHaveFocus()
    expect(link).toHaveAttribute('href', '#main-content')
    expect(screen.getByRole('main')).toHaveAttribute('id', 'main-content')
  })

  it('should show the page in the content area', () => {
    renderLayout()

    expect(
      within(screen.getByTestId('layout-content')).getByText('page content'),
    ).toBeInTheDocument()
  })

  it('should show the name of the lan party in the header', () => {
    useSettings().settings.value.config.name = 'Frag Night'

    renderLayout()

    expect(
      within(screen.getByTestId('layout-header')).getByText('Frag Night'),
    ).toBeInTheDocument()
  })

  it('should show the menu entries the user may open in the sidebar', () => {
    setMenu([
      { id: 1, key: 'home', isActive: true, props: { to: '/' } },
      {
        id: 2,
        key: 'users',
        isActive: true,
        needPermission: true,
        permissionRouteName: 'usersList',
        props: { to: '/admin/users' },
      },
      {
        id: 3,
        key: 'settings',
        isActive: true,
        needPermission: true,
        permissionRouteName: 'settingsEdit',
        props: { to: '/admin/settings' },
      },
    ])
    grantPermissions('usersList')

    renderLayout()

    const sidebar = screen.getByTestId('layout-sidebar')
    expect(within(sidebar).getByText('menu.home')).toBeInTheDocument()
    expect(within(sidebar).getByText('menu.users')).toBeInTheDocument()
    expect(within(sidebar).queryByText('menu.settings')).not.toBeInTheDocument()
  })

  it('should show the sidebar next to the content on wide screens', async () => {
    setWindowWidth(1400)

    renderLayout()

    await waitFor(() => {
      expect(isSidebarOpen()).toBe(true)
    })
    expect(isSidebarBesideContent()).toBe(true)
  })

  it('should hide the sidebar when the window shrinks below the breakpoint', async () => {
    setWindowWidth(1400)
    renderLayout()
    await waitFor(() => {
      expect(isSidebarOpen()).toBe(true)
    })

    await resizeWindow(1000)

    await waitFor(() => {
      expect(isSidebarOpen()).toBe(false)
    })
    expect(isSidebarBesideContent()).toBe(false)
  })

  it('should show the sidebar again when the window grows past the breakpoint', async () => {
    renderLayout()
    expect(isSidebarOpen()).toBe(false)

    await resizeWindow(1400)

    await waitFor(() => {
      expect(isSidebarOpen()).toBe(true)
    })
    expect(isSidebarBesideContent()).toBe(true)
  })

  it('should open and close the sidebar with the drawer icon', async () => {
    renderLayout()
    expect(isSidebarOpen()).toBe(false)

    await userEvent.click(screen.getByTestId('drawer-icon'))
    expect(isSidebarOpen()).toBe(true)

    await userEvent.click(screen.getByTestId('drawer-icon'))
    expect(isSidebarOpen()).toBe(false)
  })

  it.each([
    [true, true],
    [false, false],
  ])(
    'should show the logout button for a logged in user %s: %s',
    (isLoggedIn, isShown) => {
      useUser().user.value.isLoggedIn = isLoggedIn

      renderLayout()

      expect(
        Boolean(screen.queryByRole('button', { name: /login\.logout/ })),
      ).toBe(isShown)
    },
  )

  it('should log the user out', async () => {
    vi.mocked(useApiCall).mockResolvedValue({})
    grantPermissions()
    renderLayout()

    await userEvent.click(screen.getByRole('button', { name: /login\.logout/ }))

    expect(useApiCall).toHaveBeenCalledExactlyOnceWith(
      '/authenticate/logout',
      { method: 'post' },
      'logout',
    )
    expect(useUser().user.value.isLoggedIn).toBe(false)
    expect(
      screen.queryByRole('button', { name: /login\.logout/ }),
    ).not.toBeInTheDocument()
  })

  it('should show the view as bar on every page', () => {
    useUser().user.value.viewAs = { permissionGroupId: 3, name: 'Helpers' }

    renderLayout()

    expect(screen.getByTestId('view-as-bar')).toHaveTextContent(
      'layout.viewAs.bar',
    )
  })

  it('should mark the app while a view runs, so the unmeasured render makes room for the bar', () => {
    useUser().user.value.viewAs = { permissionGroupId: 3, name: 'Helpers' }

    const { container } = renderLayout()

    expect(
      container.querySelector('.v-application.layout--viewing'),
    ).not.toBeNull()
  })
})

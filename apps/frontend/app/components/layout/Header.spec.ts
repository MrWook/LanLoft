// @vitest-environment jsdom
import { h } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { VLayout } from 'vuetify/components'
import { createMemoryHistory, createRouter } from 'vue-router'
import renderComponent from '~~/tests/utils/renderComponent'
import grantPermissions from '~~/tests/utils/grantPermissions'
import { setLiveUpdatesConnected } from '~~/tests/utils/liveUpdates'
import useUser from '~/composables/useUser'
import useTypes from '~/composables/useTypes'
import useApiCall from '~/composables/utils/useApiCall'
import { MeStatus } from '@repo/shared/src/api/authenticate/meTypes'
import Header from './Header.vue'
import HeaderViewAs from './HeaderViewAs.vue'

vi.mock('~/composables/utils/useApiCall')

type HeaderProps = InstanceType<typeof Header>['$props']

// VAppBar only renders inside a Vuetify layout, so check emits with
// `onEventName: vi.fn()` props
const renderHeader = (props: Partial<HeaderProps> = {}) => {
  return renderComponent(VLayout, {
    slots: {
      default: () =>
        h(Header, { title: 'LanLoft', showLogoutButton: false, ...props }),
    },
    global: {
      // Nuxt registers it, a spec does
      components: { LayoutHeaderViewAs: HeaderViewAs },
      // the profile button is a router link, which has no href without a router
      plugins: [
        createRouter({
          history: createMemoryHistory(),
          routes: [{ path: '/:path(.*)*', component: { render: () => null } }],
        }),
      ],
      // The dialogs bring their own api calls and are covered by their own specs, like the sound switch
      stubs: {
        DialogLogin: true,
        DialogFeedback: true,
        AnnouncementSoundButton: true,
        LayoutHeaderBalance: true,
        LayoutHeaderSearch: true,
      },
    },
  })
}

describe('Header', () => {
  it('should show the search field', () => {
    renderHeader()

    expect(screen.getByTestId('layout-header')).toContainElement(
      document.querySelector('layout-header-search-stub'),
    )
  })

  it('should show the title as link to the home page', () => {
    renderHeader()

    expect(screen.getByRole('link', { name: 'LanLoft' })).toHaveAttribute(
      'href',
      '/',
    )
  })

  it('should name the drawer icon for screen readers', () => {
    renderHeader()

    expect(screen.getByRole('button', { name: 'toggleMenu' })).toBe(
      screen.getByTestId('drawer-icon'),
    )
  })

  it('should emit drawer when the drawer icon is clicked', async () => {
    const onDrawer = vi.fn()
    renderHeader({ onDrawer })

    await userEvent.click(screen.getByTestId('drawer-icon'))

    expect(onDrawer).toHaveBeenCalledOnce()
  })

  it.each([
    [true, true],
    [false, false],
  ])(
    'should show the logout button for showLogoutButton %s: %s',
    (showLogoutButton, isShown) => {
      renderHeader({ showLogoutButton })

      expect(
        Boolean(screen.queryByRole('button', { name: /login\.logout/ })),
      ).toBe(isShown)
    },
  )

  it('should emit logout when the logout button is clicked', async () => {
    const onLogout = vi.fn()
    renderHeader({ showLogoutButton: true, onLogout })

    await userEvent.click(screen.getByRole('button', { name: /login\.logout/ }))

    expect(onLogout).toHaveBeenCalledOnce()
  })

  it('should hide the profile link while logged out', () => {
    renderHeader()

    expect(
      screen.queryByRole('link', { name: /login\.profile/ }),
    ).not.toBeInTheDocument()
  })

  it('should hide the profile link without the permission to change the password', () => {
    grantPermissions()

    renderHeader()

    expect(
      screen.queryByRole('link', { name: /login\.profile/ }),
    ).not.toBeInTheDocument()
  })

  it('should link to the profile with the permission to change the password', () => {
    grantPermissions('profileUpdate')

    renderHeader()

    expect(
      screen.getByRole('link', { name: /login\.profile/ }),
    ).toHaveAttribute('href', '/profile')
  })

  it('should link to the profile without the permission when the password has to be changed', () => {
    grantPermissions()
    useUser().user.value.mustChangePassword = true

    renderHeader()

    expect(
      screen.getByRole('link', { name: /login\.profile/ }),
    ).toHaveAttribute('href', '/profile')
  })

  it('should offer the login and the feedback dialog', () => {
    renderHeader()

    const header = screen.getByTestId('layout-header')
    expect(header.querySelector('dialog-login-stub')).not.toBeNull()
    expect(header.querySelector('dialog-feedback-stub')).not.toBeNull()
  })

  it('should show the sound switch, then the feedback, then the login, where the logout is once logged in', () => {
    renderHeader()

    const header = screen.getByTestId('layout-header')
    const stubs = [
      ...header.querySelectorAll(
        'announcement-sound-button-stub, dialog-feedback-stub, dialog-login-stub',
      ),
    ].map((stub) => stub.tagName.toLowerCase())
    expect(stubs).toEqual([
      'announcement-sound-button-stub',
      'dialog-feedback-stub',
      'dialog-login-stub',
    ])
  })

  describe('account menu of a phone', () => {
    it('should offer the profile and the logout', async () => {
      grantPermissions('profileUpdate')
      const onLogout = vi.fn()
      renderHeader({ showLogoutButton: true, onLogout })

      await userEvent.click(screen.getByTestId('header-account-menu'))

      expect(
        await screen.findByTestId('header-account-profile'),
      ).toHaveAttribute('href', '/profile')
      await userEvent.click(screen.getByTestId('header-account-logout'))
      expect(onLogout).toHaveBeenCalledOnce()
    })

    it('should not be there for a guest', () => {
      renderHeader()

      expect(
        screen.queryByTestId('header-account-menu'),
      ).not.toBeInTheDocument()
    })
  })

  describe('offline marker', () => {
    afterEach(() => {
      vi.useRealTimers()
    })

    it('should not warn about a connection that is still opening', async () => {
      vi.useFakeTimers()
      renderHeader()

      await vi.advanceTimersByTimeAsync(4000)

      expect(screen.queryByTestId('header-offline')).not.toBeInTheDocument()
    })

    it('should warn once the live updates stayed down for a few seconds', async () => {
      vi.useFakeTimers()
      renderHeader()

      await vi.advanceTimersByTimeAsync(5000)

      expect(screen.getByTestId('header-offline')).toHaveAttribute(
        'aria-label',
        'layout.offline',
      )
    })

    it('should hide the warning once the live updates are back', async () => {
      vi.useFakeTimers()
      renderHeader()
      await vi.advanceTimersByTimeAsync(5000)

      setLiveUpdatesConnected(true)
      await vi.advanceTimersByTimeAsync(5000)

      expect(screen.queryByTestId('header-offline')).not.toBeInTheDocument()
    })
  })

  describe('view as', () => {
    const grantViewAs = () => {
      grantPermissions('viewAsGroup')
      useTypes().types.value.permissionGroups = [
        { id: 1, name: 'admin' },
        { id: 3, name: 'Helpers' },
      ]
    }

    it('should start a view from the user menu', async () => {
      vi.mocked(useApiCall)
        .mockResolvedValueOnce(true)
        .mockResolvedValueOnce({
          status: MeStatus.LOGGED_IN,
          viewAs: { permissionGroupId: 3, name: 'Helpers' },
          permissions: [],
        })
      grantViewAs()
      renderHeader()

      await userEvent.click(screen.getByTestId('header-view-as'))
      // the admin group would show nothing new
      expect(screen.queryByText('admin')).not.toBeInTheDocument()
      await userEvent.click(await screen.findByText('Helpers'))

      expect(useApiCall).toHaveBeenNthCalledWith(
        1,
        '/authenticate/view-as',
        { method: 'put', body: { permissionGroupId: 3 } },
        'viewAs',
      )
      expect(useUser().user.value.viewAs).toEqual({
        permissionGroupId: 3,
        name: 'Helpers',
      })
    })

    it('should hide View as without the permission', () => {
      grantPermissions('profileUpdate')

      renderHeader()

      expect(screen.queryByTestId('header-view-as')).not.toBeInTheDocument()
    })

    it('should switch the view directly while one is running, also when the viewed group lacks the permission', async () => {
      vi.mocked(useApiCall)
        .mockResolvedValueOnce(true)
        .mockResolvedValueOnce({
          status: MeStatus.LOGGED_IN,
          viewAs: { permissionGroupId: 3, name: 'Helpers' },
          permissions: [],
        })
      grantViewAs()
      useUser().user.value.viewAs = { permissionGroupId: 4, name: 'Cooks' }
      useUser().user.value.permissions = []
      renderHeader()

      await userEvent.click(screen.getByTestId('header-view-as'))
      await userEvent.click(await screen.findByText('Helpers'))

      expect(useApiCall).toHaveBeenNthCalledWith(
        1,
        '/authenticate/view-as',
        { method: 'put', body: { permissionGroupId: 3 } },
        'viewAs',
      )
    })
  })
})

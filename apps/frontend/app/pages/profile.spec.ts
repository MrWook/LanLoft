// @vitest-environment jsdom
import { ref } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor, within } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import renderComponent from '~~/tests/utils/renderComponent'
import useUser from '~/composables/useUser'
import useApiCall from '~/composables/utils/useApiCall'
import grantPermissions from '~~/tests/utils/grantPermissions'
import { DO_NOT_DISTURB_FOREVER } from '@repo/shared/src/api/profile/doNotDisturb.schema'
import { MeStatus } from '@repo/shared/src/api/authenticate/meTypes'
import Profile from './profile.vue'
import { pageTitle } from '~~/tests/utils/pageTitle'

vi.mock('~/composables/utils/useApiCall')
vi.mock('~/composables/pages/general/useProfile', () => ({
  default: () => ({
    profile: ref({
      username: 'gordon',
      nickname: 'Gordon',
      clanTag: null,
      steam: null,
      discord: null,
      battleNet: null,
      epic: null,
    }),
    nicknameTaken: ref(false),
    isLoadFailed: ref(false),
    isAllowedToEdit: ref(true),
    load: vi.fn(),
    save: vi.fn(),
  }),
}))

const fillForm = async ({
  currentPassword = 'old-secret',
  newPassword = 'new-secret',
  confirmPassword = undefined as string | undefined,
} = {}) => {
  await userEvent.type(
    screen.getByLabelText('pages.profile.currentPassword'),
    currentPassword,
  )
  await userEvent.type(
    screen.getByLabelText('pages.profile.newPassword'),
    newPassword,
  )
  await userEvent.type(
    screen.getByLabelText('pages.profile.confirmPassword'),
    confirmPassword ?? newPassword,
  )
}

const save = async () => {
  // the profile card has a save button too
  await userEvent.click(
    within(screen.getByTestId('profile-password')).getByRole('button', {
      name: 'pages.profile.passwordTitle',
    }),
  )
}

describe('profile page', () => {
  beforeEach(() => {
    vi.mocked(useApiCall).mockReset()
    const { user } = useUser()
    user.value.isLoggedIn = true
    user.value.username = 'gordon'
    user.value.mustChangePassword = false
    // Most of the specs are about the password form, which sits on the account tab.
    useRoute().query.tab = 'account'
  })

  it('should set the page title', () => {
    renderComponent(Profile)

    expect(pageTitle()).toBe('pages.profile.header')
  })

  it('should show the account card to a user who may export their data', () => {
    grantPermissions('profileExport')
    renderComponent(Profile)

    expect(screen.getByTestId('profile-account')).toBeVisible()
  })

  it('should head the page like the other pages', () => {
    renderComponent(Profile)

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      'pages.profile.header',
    )
  })

  it('should name the account', () => {
    renderComponent(Profile)

    expect(screen.getByTestId('profile-username')).toHaveTextContent(
      'pages.profile.username',
    )
  })

  it.each([
    [true, true],
    [false, false],
  ])(
    'should tell to change the password for mustChangePassword %s: %s',
    (mustChangePassword, isShown) => {
      useUser().user.value.mustChangePassword = mustChangePassword

      renderComponent(Profile)

      expect(
        Boolean(screen.queryByText('pages.profile.mustChangePassword')),
      ).toBe(isShown)
    },
  )

  it('should open the profile card without a tab in the address', () => {
    useRoute().query = {}

    renderComponent(Profile)

    expect(screen.getByTestId('profile-card')).toBeVisible()
    expect(screen.getByTestId('profile-password')).not.toBeVisible()
    expect(screen.getByTestId('profile-notifications')).not.toBeVisible()
  })

  it('should show the chat tab only to a user who may block in the chat', () => {
    const tabNames = () =>
      screen.queryAllByRole('tab').map((tab) => tab.textContent.trim())
    const view = renderComponent(Profile)

    expect(tabNames()).toEqual([
      'pages.profile.tabs.profile',
      'pages.profile.tabs.account',
      'pages.profile.tabs.notifications',
      'pages.profile.tabs.home',
    ])

    view.unmount()
    grantPermissions('chatBlocks')
    renderComponent(Profile)

    expect(tabNames()).toContain('pages.profile.tabs.chat')
  })

  it('should keep the address on the tab that was picked', async () => {
    useRoute().query = {}
    renderComponent(Profile)

    await userEvent.click(
      screen.getByRole('tab', { name: 'pages.profile.tabs.notifications' }),
    )

    expect(navigateTo).toHaveBeenCalledWith(
      { query: { tab: 'notifications' } },
      { replace: true },
    )
    expect(screen.getByTestId('profile-notifications')).toBeVisible()
    expect(screen.getByTestId('profile-card')).not.toBeVisible()
  })

  it('should show the password card on any tab while the password has to be changed', () => {
    useUser().user.value.mustChangePassword = true
    useRoute().query.tab = 'home'

    renderComponent(Profile)

    expect(screen.getByTestId('profile-password')).toBeVisible()
    expect(screen.queryByTestId('profile-tabs')).not.toBeInTheDocument()
  })

  it('should show only the password card while the password has to be changed', () => {
    grantPermissions('profileExport')
    useUser().user.value.mustChangePassword = true

    renderComponent(Profile)

    expect(screen.getByTestId('profile-password')).toBeVisible()
    expect(screen.queryByTestId('profile-card')).not.toBeInTheDocument()
    expect(
      screen.queryByTestId('profile-notifications'),
    ).not.toBeInTheDocument()
    expect(screen.queryByTestId('profile-account')).not.toBeInTheDocument()
  })

  it('should name the password button after what it does', () => {
    renderComponent(Profile)

    expect(
      within(screen.getByTestId('profile-password')).queryByRole('button', {
        name: 'form.save',
      }),
    ).not.toBeInTheDocument()
    expect(
      within(screen.getByTestId('profile-password')).getByRole('button', {
        name: 'pages.profile.passwordTitle',
      }),
    ).toBeVisible()
  })

  it('should name the minimum length of the new password up front', () => {
    renderComponent(Profile)

    expect(
      screen.getByText('pages.profile.newPasswordHint'),
    ).toBeInTheDocument()
  })

  it('should clear the mismatch once the new password is corrected to match', async () => {
    renderComponent(Profile)

    await fillForm({ newPassword: 'new-secrex', confirmPassword: 'new-secret' })
    expect(
      await screen.findByText('pages.profile.passwordMismatch'),
    ).toBeInTheDocument()

    const newPassword = screen.getByLabelText('pages.profile.newPassword')
    await userEvent.clear(newPassword)
    await userEvent.type(newPassword, 'new-secret')

    await waitFor(() => {
      expect(
        screen.queryByText('pages.profile.passwordMismatch'),
      ).not.toBeInTheDocument()
    })
  })

  it('should hide the passwords and let password managers fill them', () => {
    renderComponent(Profile)

    expect(
      screen.getByLabelText('pages.profile.currentPassword'),
    ).toHaveAttribute('autocomplete', 'current-password')
    for (const label of [
      'pages.profile.newPassword',
      'pages.profile.confirmPassword',
    ]) {
      expect(screen.getByLabelText(label)).toHaveAttribute(
        'autocomplete',
        'new-password',
      )
    }
    for (const label of [
      'pages.profile.currentPassword',
      'pages.profile.newPassword',
      'pages.profile.confirmPassword',
    ]) {
      expect(screen.getByLabelText(label)).toHaveAttribute('type', 'password')
    }
  })

  it('should require all fields', async () => {
    renderComponent(Profile)

    await save()

    expect(await screen.findAllByText('form.validation.required')).toHaveLength(
      3,
    )
    expect(useApiCall).not.toHaveBeenCalled()
  })

  it('should refuse a new password shorter than 2 characters', async () => {
    renderComponent(Profile)

    await fillForm({ newPassword: 'a' })
    await save()

    expect(
      await screen.findByText('form.validation.minLength'),
    ).toBeInTheDocument()
    expect(useApiCall).not.toHaveBeenCalled()
  })

  it('should refuse a confirmation that differs from the new password', async () => {
    renderComponent(Profile)

    await fillForm({ confirmPassword: 'new-secrex' })
    await save()

    expect(
      await screen.findByText('pages.profile.passwordMismatch'),
    ).toBeInTheDocument()
    expect(useApiCall).not.toHaveBeenCalled()
  })

  it('should change the password, drop the flag and empty the form', async () => {
    // the change is followed by /authenticate/me, which answers the session with the new expiry
    vi.mocked(useApiCall).mockImplementation(async (route) => {
      return route === '/authenticate/me'
        ? {
            status: MeStatus.LOGGED_IN,
            exp: '2099-01-01T00:00:00.000Z',
            username: 'gordon',
            userId: 1,
            permissions: [],
            mustChangePassword: false,
            isSuper: false,
          }
        : true
    })
    useUser().user.value.mustChangePassword = true
    renderComponent(Profile)

    await fillForm()
    await save()

    expect(useApiCall).toHaveBeenCalledWith(
      '/profile/password',
      {
        method: 'put',
        body: { currentPassword: 'old-secret', newPassword: 'new-secret' },
      },
      'pages.profile.changePassword',
    )
    await waitFor(() => {
      expect(
        screen.getByLabelText('pages.profile.currentPassword'),
      ).toHaveValue('')
    })
    expect(useUser().user.value.mustChangePassword).toBe(false)
    expect(
      screen.queryByText('pages.profile.mustChangePassword'),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByText('form.validation.required'),
    ).not.toBeInTheDocument()
    expect(await screen.findByTestId('profile-card')).toBeInTheDocument()
  })

  it('should keep the form when the change fails', async () => {
    vi.mocked(useApiCall).mockResolvedValue(null)
    renderComponent(Profile)

    await fillForm()
    await save()

    await waitFor(() => {
      expect(useApiCall).toHaveBeenCalledOnce()
    })
    expect(screen.getByLabelText('pages.profile.currentPassword')).toHaveValue(
      'old-secret',
    )
  })

  it('should list the followed games', async () => {
    grantPermissions('gameFollow')
    useRoute().query.tab = 'notifications'
    vi.mocked(useApiCall).mockResolvedValue(['Doom', 'Quake'])
    renderComponent(Profile)

    const card = await screen.findByTestId('profile-game-follows')
    expect(await within(card).findByText('Doom')).toBeVisible()
    expect(within(card).getByText('Quake')).toBeVisible()
  })

  it('should unfollow from the profile', async () => {
    grantPermissions('gameFollow')
    vi.mocked(useApiCall).mockResolvedValueOnce(['Doom'])
    renderComponent(Profile)
    await screen.findByText('Doom')

    vi.mocked(useApiCall).mockResolvedValue(true)
    await userEvent.click(screen.getByTestId('profile-game-follows-remove'))

    expect(useApiCall).toHaveBeenLastCalledWith(
      '/profile/game-follows/Doom',
      { method: 'delete' },
      'pages.gameFollow',
    )
    await waitFor(() => {
      expect(screen.queryByText('Doom')).not.toBeInTheDocument()
    })
  })

  it('should leave out the followed games without gameFollow', () => {
    renderComponent(Profile)

    expect(screen.queryByTestId('profile-game-follows')).not.toBeInTheDocument()
  })

  describe('do not disturb', () => {
    const choose = async (testId: string) => {
      await userEvent.click(screen.getByTestId('do-not-disturb-menu'))
      await userEvent.click(await screen.findByTestId(testId))
    }

    beforeEach(() => {
      vi.useFakeTimers({ toFake: ['Date'] })
      vi.setSystemTime(new Date(2026, 11, 26, 15, 30))
      useRoute().query.tab = 'notifications'
      grantPermissions('doNotDisturb')
      vi.mocked(useApiCall).mockResolvedValue(true)
    })

    afterEach(() => {
      vi.useRealTimers()
    })

    it('should set do not disturb until tomorrow 10:00 when chosen after 10:00', async () => {
      renderComponent(Profile)

      await choose('do-not-disturb-morning')

      expect(useApiCall).toHaveBeenCalledWith(
        '/profile/do-not-disturb',
        {
          method: 'put',
          body: { until: new Date(2026, 11, 27, 10, 0).toISOString() },
        },
        'pages.doNotDisturb',
      )
    })

    it('should set do not disturb until 10:00 of the same day when chosen after midnight', async () => {
      vi.setSystemTime(new Date(2026, 11, 27, 1, 0))
      renderComponent(Profile)

      await choose('do-not-disturb-morning')

      expect(useApiCall).toHaveBeenCalledWith(
        '/profile/do-not-disturb',
        {
          method: 'put',
          body: { until: new Date(2026, 11, 27, 10, 0).toISOString() },
        },
        'pages.doNotDisturb',
      )
    })

    it('should set do not disturb for 1 hour', async () => {
      renderComponent(Profile)

      await choose('do-not-disturb-one-hour')

      expect(useApiCall).toHaveBeenCalledWith(
        '/profile/do-not-disturb',
        {
          method: 'put',
          body: { until: new Date(2026, 11, 26, 16, 30).toISOString() },
        },
        'pages.doNotDisturb',
      )
    })

    it('should set do not disturb until it is switched off', async () => {
      renderComponent(Profile)

      await choose('do-not-disturb-forever')

      expect(useApiCall).toHaveBeenCalledWith(
        '/profile/do-not-disturb',
        { method: 'put', body: { until: DO_NOT_DISTURB_FOREVER } },
        'pages.doNotDisturb',
      )
    })

    it('should switch do not disturb off', async () => {
      renderComponent(Profile)

      await choose('do-not-disturb-off')

      expect(useApiCall).toHaveBeenCalledWith(
        '/profile/do-not-disturb',
        { method: 'put', body: { until: null } },
        'pages.doNotDisturb',
      )
    })

    it('should leave out the menu without doNotDisturb', () => {
      grantPermissions()
      renderComponent(Profile)

      expect(
        screen.queryByTestId('do-not-disturb-menu'),
      ).not.toBeInTheDocument()
    })
  })
})

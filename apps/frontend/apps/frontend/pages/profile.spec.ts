// @vitest-environment jsdom
import { ref } from 'vue'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor, within } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import renderComponent from '~~/tests/utils/renderComponent'
import useUser from '~/composables/useUser'
import useApiCall from '~/composables/utils/useApiCall'
import grantPermissions from '~~/tests/utils/grantPermissions'
import { MeStatus } from '@repo/shared/src/api/authenticate/meTypes'
import Profile from './profile.vue'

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
      name: 'form.save',
    }),
  )
}

describe('profile page', () => {
  beforeEach(() => {
    vi.mocked(useApiCall).mockReset()
    const { user } = useUser()
    user.value.isLoggedIn = true
    user.value.username = 'gordon'
  })

  it('should set the page title', () => {
    renderComponent(Profile)

    expect(useHead).toHaveBeenCalledWith({ title: 'pages.profile.header' })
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

  it('should render the profile card before the password card', () => {
    renderComponent(Profile)

    const password = screen.getByTestId('profile-password')
    const profileColumn = screen.getByTestId('profile-card').closest('.v-col')
    expect(profileColumn).not.toHaveClass('order-1')
    expect(
      profileColumn!.compareDocumentPosition(password) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
  })

  it('should move the profile card behind the password card while the password has to be changed', () => {
    useUser().user.value.mustChangePassword = true

    renderComponent(Profile)

    expect(screen.getByTestId('profile-card').closest('.v-col')).toHaveClass(
      'order-1',
    )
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
})

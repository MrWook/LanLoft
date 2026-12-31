// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor, within } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { UserStatus } from '@repo/shared/src/api/userTypes'
import renderComponent from '~~/tests/utils/renderComponent'
import useApiCall from '~/composables/utils/useApiCall'
import useUser from '~/composables/useUser'
import useSettings from '~/composables/useSettings'
import DialogRegister from './DialogRegister.vue'

vi.mock('~/composables/utils/useApiCall')

const renderDialog = async (selfRegistrationApproval = true) => {
  useSettings().settings.value.config.selfRegistrationApproval =
    selfRegistrationApproval
  const view = renderComponent(DialogRegister, {
    props: { modelValue: true },
  })
  await screen.findByText('register.title')
  return view
}

const fillForm = async (
  username: string,
  password: string,
  confirmPassword = password,
) => {
  await userEvent.type(screen.getByLabelText('login.username'), username)
  await userEvent.type(screen.getByLabelText('login.password'), password)
  await userEvent.type(
    screen.getByLabelText('register.confirmPassword'),
    confirmPassword,
  )
}

const submit = async () => {
  await userEvent.click(screen.getByRole('button', { name: 'register.signUp' }))
}

const registerAnswer = (answer: object | null, mustHaves: object | null) => {
  vi.mocked(useApiCall).mockImplementation((url: string) => {
    return Promise.resolve(url === '/general/downloads' ? mustHaves : answer)
  })
}

describe('DialogRegister', () => {
  beforeEach(() => {
    vi.mocked(useApiCall).mockReset()
  })

  it.each([
    [true, true],
    [false, false],
  ])(
    'should tell about the approval for the setting %s: %s',
    async (selfRegistrationApproval, isShown) => {
      await renderDialog(selfRegistrationApproval)

      expect(screen.queryByTestId('register-approval-info') !== null).toBe(
        isShown,
      )
    },
  )

  it('should hide both passwords', async () => {
    await renderDialog()

    for (const label of ['login.password', 'register.confirmPassword']) {
      expect(screen.getByLabelText(label)).toHaveAttribute('type', 'password')
    }
  })

  it('should require every field', async () => {
    await renderDialog()

    await submit()

    expect(await screen.findAllByText('form.validation.required')).toHaveLength(
      3,
    )
    expect(useApiCall).not.toHaveBeenCalled()
  })

  it('should refuse a username of spaces only', async () => {
    await renderDialog()

    await fillForm('   ', 'secret')
    await submit()

    expect(await screen.findByText('form.validation.required')).toBeVisible()
    expect(useApiCall).not.toHaveBeenCalled()
  })

  it('should refuse passwords that differ', async () => {
    await renderDialog()

    await fillForm('newbie', 'secret', 'secrte')
    await submit()

    expect(
      await screen.findByText('register.passwordMismatch'),
    ).toBeInTheDocument()
    expect(useApiCall).not.toHaveBeenCalled()
  })

  it('should clear the mismatch once the password is corrected to match', async () => {
    await renderDialog()

    await fillForm('newbie', 'secrte', 'secret')
    expect(
      await screen.findByText('register.passwordMismatch'),
    ).toBeInTheDocument()

    const password = screen.getByLabelText('login.password')
    await userEvent.clear(password)
    await userEvent.type(password, 'secret')

    await waitFor(() => {
      expect(
        screen.queryByText('register.passwordMismatch'),
      ).not.toBeInTheDocument()
    })
  })

  it('should sign up once for a double click', async () => {
    const answer = Promise.withResolvers<object | null>()
    vi.mocked(useApiCall).mockImplementation((url: string) =>
      url === '/general/downloads' ? Promise.resolve([]) : answer.promise,
    )
    const view = await renderDialog()
    await fillForm('newbie', 'secret')

    await submit()
    await submit()
    answer.resolve({ status: UserStatus.REGISTERED })

    await waitFor(() => {
      expect(view.emitted('update:modelValue')).toEqual([[false]])
    })
    expect(
      vi
        .mocked(useApiCall)
        .mock.calls.filter(([url]) => url === '/authenticate/register'),
    ).toHaveLength(1)
  })

  it('should sign up without the confirmation and close', async () => {
    registerAnswer({ status: UserStatus.REGISTERED }, [])
    const view = await renderDialog()

    await fillForm('newbie', 'secret')
    await submit()

    expect(useApiCall).toHaveBeenCalledWith(
      '/authenticate/register',
      { method: 'post', body: { username: 'newbie', password: 'secret' } },
      'register.pending',
    )
    expect(screen.queryByTestId('register-must-haves')).toBeNull()
    await waitFor(() => {
      expect(view.emitted('update:modelValue')).toEqual([[false]])
    })
    expect(useUser().user.value.isLoggedIn).toBe(false)
    expect(navigateTo).not.toHaveBeenCalled()
  })

  it('should log in an active account and show its profile', async () => {
    registerAnswer(
      {
        status: UserStatus.ACTIVE,
        session: {
          exp: '2099-01-01T00:00:00.000Z',
          username: 'newbie',
          userId: 7,
          mustChangePassword: false,
          permissions: [],
        },
      },
      [],
    )
    await renderDialog(false)

    await fillForm('newbie', 'secret')
    await submit()

    await waitFor(() => {
      expect(navigateTo).toHaveBeenCalledWith('/profile')
    })
    expect(useApiCall).toHaveBeenCalledWith(
      '/authenticate/register',
      expect.anything(),
      'register.active',
    )
    expect(useUser().user.value).toMatchObject({
      isLoggedIn: true,
      username: 'newbie',
    })
  })

  it('should list the must-haves after the sign-up', async () => {
    registerAnswer({ status: UserStatus.REGISTERED }, [
      { id: 1, name: 'Anti-cheat', isMustHave: true },
      { id: 2, name: 'Wallpaper', isMustHave: false },
      { id: 3, name: 'Map pack', isMustHave: true },
    ])
    const view = await renderDialog()

    await fillForm('newbie', 'secret')
    await submit()

    const list = await screen.findByTestId('register-must-haves')
    const links = within(list).getAllByRole('link')
    expect(links.map((link) => link.textContent)).toEqual([
      'Anti-cheat',
      'Map pack',
    ])
    for (const link of links) {
      expect(link).toHaveAttribute('href', '/general/downloads')
    }
    expect(screen.getByText('register.mustHaves')).toBeInTheDocument()
    // The dialog stays open until the user has read the list.
    expect(view.emitted('update:modelValue')).toBeUndefined()
  })

  it('should show no list without must-haves', async () => {
    registerAnswer({ status: UserStatus.REGISTERED }, [
      { id: 2, name: 'Wallpaper', isMustHave: false },
    ])
    const view = await renderDialog()

    await fillForm('newbie', 'secret')
    await submit()

    await waitFor(() => {
      expect(view.emitted('update:modelValue')).toEqual([[false]])
    })
    expect(screen.queryByTestId('register-must-haves')).toBeNull()
  })

  it('should show no list and no error when the downloads fail to load', async () => {
    registerAnswer({ status: UserStatus.REGISTERED }, null)
    const view = await renderDialog()

    await fillForm('newbie', 'secret')
    await submit()

    await waitFor(() => {
      expect(view.emitted('update:modelValue')).toEqual([[false]])
    })
    expect(screen.queryByTestId('register-must-haves')).toBeNull()
  })

  it('should stay open when the sign-up fails', async () => {
    vi.mocked(useApiCall).mockResolvedValue(null)
    const view = await renderDialog()

    await fillForm('newbie', 'secret')
    await submit()

    expect(useApiCall).toHaveBeenCalledOnce()
    expect(view.emitted('update:modelValue')).toBeUndefined()
    expect(screen.getByLabelText('login.username')).toHaveValue('newbie')
  })
})

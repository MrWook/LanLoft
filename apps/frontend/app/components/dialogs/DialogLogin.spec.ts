// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import renderComponent from '~~/tests/utils/renderComponent'
import useApiCall from '~/composables/utils/useApiCall'
import useUser from '~/composables/useUser'
import useSettings from '~/composables/useSettings'
import useLoginDialog from '~/composables/useLoginDialog'
import DialogLogin from './DialogLogin.vue'

vi.mock('~/composables/utils/useApiCall')

const openDialog = async () => {
  await userEvent.click(screen.getByRole('button', { name: /login.login/ }))
  await screen.findByText('login.title')
}

const fillForm = async (username: string, password: string) => {
  await userEvent.type(screen.getByLabelText('login.username'), username)
  await userEvent.type(screen.getByLabelText('login.password'), password)
}

describe('DialogLogin', () => {
  beforeEach(() => {
    vi.mocked(useApiCall).mockReset()
  })

  it('should show the login button while logged out', () => {
    renderComponent(DialogLogin)

    expect(
      screen.getByRole('button', { name: /login.login/ }),
    ).toBeInTheDocument()
  })

  it('should tell on hover that only accounts from the orga can log in', async () => {
    renderComponent(DialogLogin)

    await userEvent.hover(screen.getByRole('button', { name: /login.login/ }))

    expect(await screen.findByText('login.hint')).toBeInTheDocument()
  })

  it('should tell on hover that visitors can sign up while it is on', async () => {
    useSettings().settings.value.config.selfRegistration = true
    renderComponent(DialogLogin)

    await userEvent.hover(screen.getByRole('button', { name: /login.login/ }))

    expect(await screen.findByText('login.hintSignUp')).toBeInTheDocument()
  })

  it('should open when another part of the app asks for the login', async () => {
    renderComponent(DialogLogin)

    useLoginDialog().openLogin()

    expect(await screen.findByText('login.title')).toBeInTheDocument()
  })

  it('should open the sign-up on signUp=1 and drop the query', async () => {
    useSettings().settings.value.config.selfRegistration = true
    useRoute().query = { signUp: '1', tab: 'rules' }

    renderComponent(DialogLogin)

    expect(await screen.findByText('register.title')).toBeVisible()
    expect(navigateTo).toHaveBeenCalledWith(
      { query: { tab: 'rules' } },
      { replace: true },
    )
  })

  it('should ignore signUp while the sign-up is closed', async () => {
    useRoute().query = { signUp: '1' }

    renderComponent(DialogLogin)

    await waitFor(() => {
      expect(navigateTo).toHaveBeenCalledWith({ query: {} }, { replace: true })
    })
    expect(screen.queryByText('register.title')).not.toBeInTheDocument()
    expect(screen.queryByText('login.title')).not.toBeInTheDocument()
  })

  it('should leave the address alone without signUp', () => {
    useSettings().settings.value.config.selfRegistration = true

    renderComponent(DialogLogin)

    expect(navigateTo).not.toHaveBeenCalled()
    expect(screen.queryByText('register.title')).not.toBeInTheDocument()
  })

  it('should offer no sign-up while it is off', async () => {
    renderComponent(DialogLogin)
    await openDialog()

    expect(screen.queryByTestId('register-link')).not.toBeInTheDocument()
    expect(screen.queryByText('register.title')).not.toBeInTheDocument()
  })

  it('shows the link while the help desk is active', async () => {
    useSettings().settings.value.activeMenuKeys = ['party', 'helpDesk']
    renderComponent(DialogLogin)
    await openDialog()

    expect(screen.getByTestId('forgot-password-link')).toBeInTheDocument()
  })

  it('hides the link while it is off', async () => {
    useSettings().settings.value.activeMenuKeys = ['party', 'faq']
    renderComponent(DialogLogin)
    await openDialog()

    expect(screen.queryByTestId('forgot-password-link')).not.toBeInTheDocument()
  })

  it('should swap the login for the forgot-password dialog', async () => {
    useSettings().settings.value.activeMenuKeys = ['party', 'helpDesk']
    renderComponent(DialogLogin)
    await openDialog()

    await userEvent.click(screen.getByTestId('forgot-password-link'))

    expect(await screen.findByText('forgotPassword.title')).toBeVisible()
    await waitFor(() => {
      expect(screen.getByText('login.title')).not.toBeVisible()
    })
  })

  it('should swap the login for the sign-up', async () => {
    useSettings().settings.value.config.selfRegistration = true
    renderComponent(DialogLogin)
    await openDialog()

    await userEvent.click(screen.getByTestId('register-link'))

    expect(await screen.findByText('register.title')).toBeVisible()
    await waitFor(() => {
      expect(screen.getByText('login.title')).not.toBeVisible()
    })
  })

  it('should hide the login button while logged in', () => {
    useUser().user.value.isLoggedIn = true

    renderComponent(DialogLogin)

    expect(
      screen.queryByRole('button', { name: /login.login/ }),
    ).not.toBeInTheDocument()
  })

  it('should require username and password', async () => {
    renderComponent(DialogLogin)
    await openDialog()

    await userEvent.click(screen.getByRole('button', { name: 'form.submit' }))

    expect(await screen.findAllByText('form.validation.required')).toHaveLength(
      2,
    )
    expect(useApiCall).not.toHaveBeenCalled()
  })

  it('should hide the password', async () => {
    renderComponent(DialogLogin)
    await openDialog()

    expect(screen.getByLabelText('login.password')).toHaveAttribute(
      'type',
      'password',
    )
  })

  it('should log in and close', async () => {
    vi.mocked(useApiCall).mockResolvedValue({
      exp: '2099-01-01T00:00:00.000Z',
      username: 'admin',
      userId: 1,
      permissions: [],
    })
    renderComponent(DialogLogin)
    await openDialog()

    await fillForm('admin', 'secret')
    await userEvent.click(screen.getByRole('button', { name: 'form.submit' }))

    expect(useApiCall).toHaveBeenCalledWith(
      '/authenticate/login',
      { method: 'post', body: { username: 'admin', password: 'secret' } },
      'login',
    )
    expect(useUser().user.value).toMatchObject({
      isLoggedIn: true,
      username: 'admin',
      userId: 1,
    })
    await waitFor(() => {
      expect(screen.getByText('login.title')).not.toBeVisible()
    })
    expect(
      screen.queryByRole('button', { name: /login.login/ }),
    ).not.toBeInTheDocument()
  })

  it('should log in once for a double click', async () => {
    const answer = Promise.withResolvers<object>()
    vi.mocked(useApiCall).mockReturnValue(answer.promise)
    renderComponent(DialogLogin)
    await openDialog()
    await fillForm('admin', 'secret')
    const submit = screen.getByRole('button', { name: 'form.submit' })

    await userEvent.click(submit)
    await userEvent.click(submit)
    answer.resolve({
      exp: '2099-01-01T00:00:00.000Z',
      username: 'admin',
      userId: 1,
      permissions: [],
    })

    await waitFor(() => {
      expect(screen.getByText('login.title')).not.toBeVisible()
    })
    expect(
      vi
        .mocked(useApiCall)
        .mock.calls.filter(([url]) => url === '/authenticate/login'),
    ).toHaveLength(1)
  })

  it.each([
    [true, true],
    [false, false],
  ])(
    'should send the user to the profile for mustChangePassword %s: %s',
    async (mustChangePassword, isSent) => {
      vi.mocked(useApiCall).mockResolvedValue({
        exp: '2099-01-01T00:00:00.000Z',
        username: 'admin',
        userId: 1,
        mustChangePassword,
        permissions: [],
      })
      renderComponent(DialogLogin)
      await openDialog()

      await fillForm('admin', 'secret')
      await userEvent.click(screen.getByRole('button', { name: 'form.submit' }))

      await waitFor(() => {
        expect(useUser().user.value.isLoggedIn).toBe(true)
      })
      expect(vi.mocked(navigateTo).mock.calls).toEqual(
        isSent ? [['/profile']] : [],
      )
    },
  )

  it('should stay open when the login fails', async () => {
    vi.mocked(useApiCall).mockResolvedValue(null)
    renderComponent(DialogLogin)
    await openDialog()

    await fillForm('admin', 'wrong')
    await userEvent.click(screen.getByRole('button', { name: 'form.submit' }))

    expect(useApiCall).toHaveBeenCalledOnce()
    expect(useUser().user.value.isLoggedIn).toBe(false)
    expect(screen.getByText('login.title')).toBeVisible()
    expect(screen.getByLabelText('login.username')).toHaveValue('admin')
  })
})

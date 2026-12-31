// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import renderComponent from '~~/tests/utils/renderComponent'
import useApiCall from '~/composables/utils/useApiCall'
import DialogForgotPassword from './DialogForgotPassword.vue'

vi.mock('~/composables/utils/useApiCall')

const renderDialog = async () => {
  const view = renderComponent(DialogForgotPassword, {
    props: { modelValue: true },
  })
  await screen.findByText('forgotPassword.title')
  return view
}

const send = async (name: string, where: string) => {
  await userEvent.type(screen.getByLabelText('forgotPassword.name'), name)
  if (where) {
    await userEvent.type(screen.getByLabelText('forgotPassword.where'), where)
  }
  await userEvent.click(
    screen.getByRole('button', { name: 'forgotPassword.send' }),
  )
}

describe('DialogForgotPassword', () => {
  beforeEach(() => {
    vi.mocked(useApiCall).mockReset()
    // The route answers 202 without a body, which useApiCall reports as true.
    vi.mocked(useApiCall).mockResolvedValue(true)
  })

  it('sends the name and where to find you', async () => {
    await renderDialog()

    await send('gordon', 'Seat A1')

    expect(useApiCall).toHaveBeenCalledWith(
      '/authenticate/forgot-password',
      { method: 'post', body: { name: 'gordon', where: 'Seat A1' } },
      'forgotPassword',
    )
  })

  it('requires the name', async () => {
    await renderDialog()

    await userEvent.click(
      screen.getByRole('button', { name: 'forgotPassword.send' }),
    )

    expect(await screen.findByText('form.validation.required')).toBeVisible()
    expect(useApiCall).not.toHaveBeenCalled()
  })

  it('refuses a name of spaces only', async () => {
    await renderDialog()

    await send('   ', '')

    expect(await screen.findByText('form.validation.required')).toBeVisible()
    expect(useApiCall).not.toHaveBeenCalled()
  })

  it('says someone will come, whatever the name', async () => {
    await renderDialog()

    await send('nobody-knows-me', '')

    expect(await screen.findByTestId('forgot-password-sent')).toHaveTextContent(
      'forgotPassword.sent',
    )
    expect(
      screen.queryByLabelText('forgotPassword.name'),
    ).not.toBeInTheDocument()
  })

  it('stays on the form when the request fails', async () => {
    vi.mocked(useApiCall).mockResolvedValue(null)
    await renderDialog()

    await send('gordon', '')

    expect(useApiCall).toHaveBeenCalledOnce()
    expect(screen.queryByTestId('forgot-password-sent')).toBeNull()
    expect(screen.getByLabelText('forgotPassword.name')).toHaveValue('gordon')
  })
})

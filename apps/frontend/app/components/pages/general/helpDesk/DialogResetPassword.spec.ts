// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import renderComponent from '~~/tests/utils/renderComponent'
import DialogResetPassword from './DialogResetPassword.vue'

describe('DialogResetPassword', () => {
  afterEach(() => {
    Reflect.deleteProperty(navigator, 'clipboard')
  })

  it('shows the password and copies it', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    })
    renderComponent(DialogResetPassword, {
      props: { modelValue: true, password: 'Xk3-9fQ2', name: 'Gordon' },
    })

    expect(await screen.findByTestId('reset-password-value')).toHaveTextContent(
      'Xk3-9fQ2',
    )
    expect(screen.getByText('pages.helpDesk.resetPassword.once')).toBeVisible()

    await userEvent.click(screen.getByTestId('reset-password-copy'))

    expect(writeText).toHaveBeenCalledWith('Xk3-9fQ2')
  })
})

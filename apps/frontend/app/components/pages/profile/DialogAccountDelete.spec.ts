// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { screen, waitFor } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import de from '~~/i18n/locales/de.json'
import en from '~~/i18n/locales/en.json'
import renderComponent from '~~/tests/utils/renderComponent'
import DialogAccountDelete from './DialogAccountDelete.vue'

const deleteAccount = vi.fn()
vi.mock('~/composables/pages/general/useAccount', () => ({
  default: () => ({ deleteAccount }),
}))

describe('DialogAccountDelete', () => {
  it('should list what is deleted and what stays without a name', () => {
    renderComponent(DialogAccountDelete, { props: { modelValue: true } })

    expect(
      screen.getByText('pages.profile.account.dialog.deleted'),
    ).toBeVisible()
    expect(screen.getByText('pages.profile.account.dialog.kept')).toBeVisible()
  })

  // The audit log keeps the entries, named as the menu names it, not as an "activity log".
  it('should name the audit log among what stays, in both languages', () => {
    renderComponent(DialogAccountDelete, { props: { modelValue: true } })

    expect(
      screen.getByText('pages.profile.account.dialog.items.auditLog'),
    ).toBeVisible()
    expect(en.pages.profile.account.dialog.items.auditLog).toContain(
      en.menu.system.auditLog.toLowerCase(),
    )
    expect(de.pages.profile.account.dialog.items.auditLog).toContain(
      de.menu.system.auditLog,
    )
  })

  // The chat messages go with the account (the foreign keys cascade), so the dialog names them among what is deleted.
  it('should name the chat messages among what is deleted', () => {
    renderComponent(DialogAccountDelete, { props: { modelValue: true } })

    expect(
      screen.getByText('pages.profile.account.dialog.items.chat'),
    ).toBeVisible()
  })

  it('should name the chat messages in the admin delete text too', () => {
    expect(en.pages.users.deleteConfirm).toContain('chat messages')
    expect(de.pages.users.deleteConfirm).toContain('Chat-Nachrichten')
  })

  it('should disable the deletion while the password is empty', async () => {
    renderComponent(DialogAccountDelete, { props: { modelValue: true } })
    const button = screen.getByRole('button', {
      name: 'pages.profile.account.dialog.submit',
    })

    expect(button).toBeDisabled()
    await userEvent.type(
      screen.getByLabelText('pages.profile.account.dialog.password'),
      'pw',
    )
    expect(button).toBeEnabled()
  })

  it('should send the password', async () => {
    deleteAccount.mockResolvedValue(true)
    renderComponent(DialogAccountDelete, { props: { modelValue: true } })

    await userEvent.type(
      screen.getByLabelText('pages.profile.account.dialog.password'),
      'pw',
    )
    await userEvent.click(
      screen.getByRole('button', {
        name: 'pages.profile.account.dialog.submit',
      }),
    )

    expect(deleteAccount).toHaveBeenCalledExactlyOnceWith('pw')
  })

  it('should empty the password when the dialog was closed and opened again', async () => {
    const view = renderComponent(DialogAccountDelete, {
      props: { modelValue: true },
    })
    const field = () =>
      screen.getByLabelText<HTMLInputElement>(
        'pages.profile.account.dialog.password',
      )
    await userEvent.type(field(), 'pw')

    await view.rerender({ modelValue: false })
    await view.rerender({ modelValue: true })

    await waitFor(() => {
      expect(field()).toHaveValue('')
    })
  })
})

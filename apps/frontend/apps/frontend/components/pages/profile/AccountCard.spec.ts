// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { screen } from '@testing-library/vue'
import renderComponent from '~~/tests/utils/renderComponent'
import grantPermissions from '~~/tests/utils/grantPermissions'
import AccountCard from './AccountCard.vue'

describe('AccountCard', () => {
  it('should not render without either permission', () => {
    renderComponent(AccountCard)

    expect(screen.queryByTestId('profile-account')).not.toBeInTheDocument()
  })

  it('should show only the download with the export permission', () => {
    grantPermissions('profileExport')
    renderComponent(AccountCard)

    expect(
      screen.getByRole('button', {
        name: 'pages.profile.account.export.button',
      }),
    ).toBeVisible()
    expect(
      screen.queryByRole('button', {
        name: 'pages.profile.account.delete.button',
      }),
    ).not.toBeInTheDocument()
  })

  it('should show only the deletion with the delete permission', () => {
    grantPermissions('profileDelete')
    renderComponent(AccountCard)

    expect(
      screen.getByRole('button', {
        name: 'pages.profile.account.delete.button',
      }),
    ).toBeVisible()
    expect(
      screen.queryByRole('button', {
        name: 'pages.profile.account.export.button',
      }),
    ).not.toBeInTheDocument()
  })
})

// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import renderComponent from '~~/tests/utils/renderComponent'
import useTypes from '~/composables/useTypes'
import useUser from '~/composables/useUser'
import { UserStatus } from '@repo/shared/src/api/userTypes'
import DialogUser from './DialogUser.vue'

const { apiCreate, apiUpdate } = vi.hoisted(() => ({
  apiCreate: vi.fn(),
  apiUpdate: vi.fn(),
}))
vi.mock('~/composables/pages/admin/useUsers', () => ({
  default: () => ({ apiCreate, apiUpdate }),
}))

const user = {
  id: 5,
  username: 'gordon',
  nickname: null,
  status: UserStatus.ACTIVE,
  isSuper: false,
  mustChangePassword: false,
  paidAt: null,
  checkedInAt: null,
  permissionGroupId: 2,
}

const selectOption = async (label: string, option: string) => {
  await userEvent.click(screen.getByLabelText(label))
  await userEvent.click(await screen.findByRole('option', { name: option }))
}

describe('DialogUser', () => {
  beforeEach(() => {
    apiCreate.mockReset()
    apiUpdate.mockReset()
    useUser().user.value.isSuper = false
    useUser().user.value.userId = 1
    useTypes().types.value.permissionGroups = [
      { id: 1, name: 'Admin' },
      { id: 2, name: 'Helper' },
      { id: 3, name: 'user' },
    ]
  })

  it('should show an empty form with the default group and status in add mode', async () => {
    renderComponent(DialogUser, { props: { modelValue: true } })

    expect(
      await screen.findByText('pages.users.dialog.header'),
    ).toBeInTheDocument()
    expect(screen.getByLabelText('pages.users.dialog.username')).toHaveValue('')
    expect(screen.getByLabelText('pages.users.dialog.password')).toHaveValue('')
    expect(screen.getByText('user')).toBeInTheDocument()
    expect(
      screen.getByText(`pages.users.status.${UserStatus.ACTIVE}`),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'form.submit' }),
    ).toBeInTheDocument()
  })

  it('should say on an edit that an empty password keeps the current one', async () => {
    renderComponent(DialogUser, { props: { modelValue: true, data: user } })

    expect(
      await screen.findByText('pages.users.dialog.passwordKeepHint'),
    ).toBeInTheDocument()
  })

  it('should not show the hint about keeping the password when adding', async () => {
    renderComponent(DialogUser, { props: { modelValue: true } })

    await screen.findByText('pages.users.dialog.header')
    expect(
      screen.queryByText('pages.users.dialog.passwordKeepHint'),
    ).not.toBeInTheDocument()
  })

  it('should hide the password', async () => {
    renderComponent(DialogUser, { props: { modelValue: true } })

    expect(
      await screen.findByLabelText('pages.users.dialog.password'),
    ).toHaveAttribute('type', 'password')
  })

  it.each([
    ['pages.users.dialog.permissionGroupId', ['Admin', 'Helper', 'user']],
    [
      'pages.users.dialog.status',
      Object.values(UserStatus).map((status) => `pages.users.status.${status}`),
    ],
  ])('should offer the options of %s', async (label, expected) => {
    renderComponent(DialogUser, { props: { modelValue: true } })
    await screen.findByText('pages.users.dialog.header')

    await userEvent.click(screen.getByLabelText(label))

    const options = await screen.findAllByRole('option')
    expect(options.map((option) => option.textContent)).toEqual(expected)
  })

  it('should require username and password in add mode', async () => {
    renderComponent(DialogUser, { props: { modelValue: true } })

    await userEvent.click(
      await screen.findByRole('button', { name: 'form.submit' }),
    )

    expect(await screen.findAllByText('form.validation.required')).toHaveLength(
      2,
    )
    expect(apiCreate).not.toHaveBeenCalled()
  })

  it('should refuse a username of spaces only', async () => {
    renderComponent(DialogUser, { props: { modelValue: true } })
    await screen.findByText('pages.users.dialog.header')

    await userEvent.type(
      screen.getByLabelText('pages.users.dialog.username'),
      '   ',
    )
    await userEvent.type(
      screen.getByLabelText('pages.users.dialog.password'),
      'secret',
    )
    await userEvent.click(screen.getByRole('button', { name: 'form.submit' }))

    expect(await screen.findByText('form.validation.required')).toBeVisible()
    expect(apiCreate).not.toHaveBeenCalled()
  })

  it('should refuse a password shorter than 2 characters', async () => {
    renderComponent(DialogUser, { props: { modelValue: true } })
    await screen.findByText('pages.users.dialog.header')

    await userEvent.type(
      screen.getByLabelText('pages.users.dialog.password'),
      'a',
    )
    await userEvent.click(screen.getByRole('button', { name: 'form.submit' }))

    expect(await screen.findByText('form.validation.minLength')).toBeVisible()
    expect(apiCreate).not.toHaveBeenCalled()
  })

  it('should start a new user in the attendee group once the groups arrived', async () => {
    const groups = useTypes().types.value.permissionGroups
    useTypes().types.value.permissionGroups = []
    renderComponent(DialogUser, { props: { modelValue: true } })
    await screen.findByText('pages.users.dialog.header')

    useTypes().types.value.permissionGroups = groups

    expect(await screen.findByText('user')).toBeInTheDocument()
  })

  it('should create the user, emit it and close', async () => {
    apiCreate.mockResolvedValue({ id: 8 })
    const view = renderComponent(DialogUser, {
      props: { modelValue: true },
    })
    await screen.findByText('pages.users.dialog.header')

    await userEvent.type(
      screen.getByLabelText('pages.users.dialog.username'),
      'alyx',
    )
    await userEvent.type(
      screen.getByLabelText('pages.users.dialog.password'),
      'secret-password',
    )
    await selectOption('pages.users.dialog.permissionGroupId', 'Helper')
    await selectOption(
      'pages.users.dialog.status',
      `pages.users.status.${UserStatus.ACTIVE}`,
    )
    await userEvent.click(screen.getByRole('button', { name: 'form.submit' }))

    const body = {
      username: 'alyx',
      password: 'secret-password',
      permissionGroupId: 2,
      status: UserStatus.ACTIVE,
      mustChangePassword: true,
      isSuper: false,
    }
    expect(apiCreate).toHaveBeenCalledWith(body)
    expect(view.emitted('save')).toEqual([[{ ...body, id: 8 }]])
    expect(view.emitted('update:modelValue')).toEqual([[false]])
    expect(screen.getByLabelText('pages.users.dialog.username')).toHaveValue('')
  })

  it('should stay open when creating fails', async () => {
    apiCreate.mockResolvedValue(null)
    const view = renderComponent(DialogUser, {
      props: { modelValue: true },
    })
    await screen.findByText('pages.users.dialog.header')

    await userEvent.type(
      screen.getByLabelText('pages.users.dialog.username'),
      'alyx',
    )
    await userEvent.type(
      screen.getByLabelText('pages.users.dialog.password'),
      'secret-password',
    )
    await userEvent.click(screen.getByRole('button', { name: 'form.submit' }))

    expect(apiCreate).toHaveBeenCalledOnce()
    expect(view.emitted('save')).toBeUndefined()
    expect(view.emitted('update:modelValue')).toBeUndefined()
    expect(screen.getByLabelText('pages.users.dialog.username')).toHaveValue(
      'alyx',
    )
  })

  it('should make a new user change the password by default', async () => {
    renderComponent(DialogUser, { props: { modelValue: true } })

    expect(
      await screen.findByLabelText('pages.users.dialog.mustChangePassword'),
    ).toBeChecked()
  })

  it('should create a user who keeps the password when unchecked', async () => {
    apiCreate.mockResolvedValue({ id: 8 })
    renderComponent(DialogUser, { props: { modelValue: true } })

    await userEvent.type(
      await screen.findByLabelText('pages.users.dialog.username'),
      'alyx',
    )
    await userEvent.type(
      screen.getByLabelText('pages.users.dialog.password'),
      'secret-password',
    )
    await userEvent.click(
      screen.getByLabelText('pages.users.dialog.mustChangePassword'),
    )
    await userEvent.click(screen.getByRole('button', { name: 'form.submit' }))

    expect(apiCreate).toHaveBeenCalledWith(
      expect.objectContaining({ mustChangePassword: false }),
    )
  })

  it('should prefill and send the flag of the user in edit mode, also for a super user', async () => {
    apiUpdate.mockResolvedValue('saved')
    renderComponent(DialogUser, {
      props: { modelValue: true, data: { ...user, isSuper: true } },
    })
    const checkbox = await screen.findByLabelText(
      'pages.users.dialog.mustChangePassword',
    )
    expect(checkbox).not.toBeChecked()

    await userEvent.click(checkbox)
    await userEvent.click(screen.getByRole('button', { name: 'form.edit' }))

    expect(apiUpdate).toHaveBeenCalledWith(
      5,
      expect.objectContaining({
        mustChangePassword: true,
        loaded: {
          status: UserStatus.ACTIVE,
          permissionGroupId: 2,
          mustChangePassword: false,
          isSuper: true,
        },
      }),
    )
  })

  // another admin changed the user since the dialog opened: the list reloads, and the form would still save the old
  // state
  it('should reload and close when the user changed meanwhile', async () => {
    apiUpdate.mockResolvedValue('userChanged')
    const view = renderComponent(DialogUser, {
      props: { modelValue: true, data: user },
    })

    await userEvent.click(
      await screen.findByRole('button', { name: 'form.edit' }),
    )

    expect(view.emitted('edit')).toHaveLength(1)
    expect(view.emitted('update:modelValue')).toEqual([[false]])
  })

  it('should be titled for editing in edit mode', async () => {
    renderComponent(DialogUser, { props: { modelValue: true, data: user } })

    expect(
      await screen.findByText('pages.users.dialog.editHeader'),
    ).toBeInTheDocument()
    expect(
      screen.queryByText('pages.users.dialog.header'),
    ).not.toBeInTheDocument()
  })

  it('should prefill the form without the password in edit mode', async () => {
    renderComponent(DialogUser, { props: { modelValue: true, data: user } })

    expect(
      await screen.findByLabelText('pages.users.dialog.username'),
    ).toHaveValue('gordon')
    expect(screen.getByLabelText('pages.users.dialog.password')).toHaveValue('')
    expect(screen.getByText('Helper')).toBeInTheDocument()
    expect(
      screen.getByText(`pages.users.status.${UserStatus.ACTIVE}`),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'form.edit' }),
    ).toBeInTheDocument()
  })

  it('should update the user without a new password, emit it and close', async () => {
    apiUpdate.mockResolvedValue('saved')
    const view = renderComponent(DialogUser, {
      props: { modelValue: true, data: user },
    })

    await selectOption(
      'pages.users.dialog.status',
      `pages.users.status.${UserStatus.BLOCKED}`,
    )
    await userEvent.click(screen.getByRole('button', { name: 'form.edit' }))

    const body = {
      username: 'gordon',
      password: '',
      permissionGroupId: 2,
      status: UserStatus.BLOCKED,
      mustChangePassword: false,
      isSuper: false,
    }
    expect(apiUpdate).toHaveBeenCalledWith(5, {
      ...body,
      loaded: {
        status: UserStatus.ACTIVE,
        permissionGroupId: 2,
        mustChangePassword: false,
        isSuper: false,
      },
    })
    expect(apiCreate).not.toHaveBeenCalled()
    expect(view.emitted('edit')).toEqual([[{ ...body, id: 5 }]])
    expect(view.emitted('update:modelValue')).toEqual([[false]])
  })

  it('should stay open when updating fails', async () => {
    apiUpdate.mockResolvedValue('failed')
    const view = renderComponent(DialogUser, {
      props: { modelValue: true, data: user },
    })

    await userEvent.click(
      await screen.findByRole('button', { name: 'form.edit' }),
    )

    expect(apiUpdate).toHaveBeenCalledOnce()
    expect(view.emitted('edit')).toBeUndefined()
    expect(view.emitted('update:modelValue')).toBeUndefined()
  })

  it('should hide group and status for a super user', async () => {
    renderComponent(DialogUser, {
      props: { modelValue: true, data: { ...user, isSuper: true } },
    })

    expect(
      await screen.findByLabelText('pages.users.dialog.username'),
    ).toHaveValue('gordon')
    expect(
      screen.queryByLabelText('pages.users.dialog.permissionGroupId'),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByLabelText('pages.users.dialog.status'),
    ).not.toBeInTheDocument()
  })

  it('should reset the form when the data is removed', async () => {
    const view = renderComponent(DialogUser, {
      props: { modelValue: true, data: user },
    })
    const usernameField = await screen.findByLabelText(
      'pages.users.dialog.username',
    )
    expect(usernameField).toHaveValue('gordon')

    await view.rerender({ modelValue: true, data: undefined })

    expect(usernameField).toHaveValue('')
    expect(
      screen.getByText(`pages.users.status.${UserStatus.ACTIVE}`),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'form.submit' }),
    ).toBeInTheDocument()
  })

  it('should not offer the super user flag to a requester who is not one', async () => {
    renderComponent(DialogUser, { props: { modelValue: true, data: user } })
    await screen.findByText('pages.users.dialog.editHeader')

    expect(
      screen.queryByLabelText('pages.users.dialog.isSuper'),
    ).not.toBeInTheDocument()
  })

  it('should let a super user make the user a super user', async () => {
    useUser().user.value.isSuper = true
    apiUpdate.mockResolvedValue('saved')
    renderComponent(DialogUser, { props: { modelValue: true, data: user } })
    await screen.findByText('pages.users.dialog.editHeader')

    await userEvent.click(screen.getByLabelText('pages.users.dialog.isSuper'))
    // a super user keeps their group and status
    expect(
      screen.queryByLabelText('pages.users.dialog.status'),
    ).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'form.edit' }))

    expect(apiUpdate).toHaveBeenCalledWith(
      5,
      expect.objectContaining({ isSuper: true }),
    )
  })

  it('should not offer a super user to take the flag from themselves', async () => {
    useUser().user.value.isSuper = true
    useUser().user.value.userId = 5
    renderComponent(DialogUser, {
      props: { modelValue: true, data: { ...user, isSuper: true } },
    })
    await screen.findByText('pages.users.dialog.editHeader')

    expect(
      screen.queryByLabelText('pages.users.dialog.isSuper'),
    ).not.toBeInTheDocument()
  })

  // The page opens the same user again without changing data, which a watch on data alone would miss.
  it('should drop a cancelled edit when the same user opens again', async () => {
    const view = renderComponent(DialogUser, {
      props: { modelValue: true, data: user },
    })
    await userEvent.type(
      await screen.findByLabelText('pages.users.dialog.username'),
      '2',
    )

    await view.rerender({ modelValue: false })
    await view.rerender({ modelValue: true })

    expect(
      await screen.findByLabelText('pages.users.dialog.username'),
    ).toHaveValue('gordon')
  })
})

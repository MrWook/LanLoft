// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { computed, defineComponent, h, ref } from 'vue'
import { screen, within } from '@testing-library/vue'
import { flushPromises } from '@vue/test-utils'
import userEvent from '@testing-library/user-event'
import { UserStatus } from '@repo/shared/src/api/userTypes'
import { renderAsyncComponent } from '~~/tests/utils/renderComponent'
import useUsers from '~/composables/pages/admin/useUsers'
import useTypes from '~/composables/useTypes'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { publishLiveUpdate } from '~~/tests/utils/liveUpdates'
import Users from './users.vue'
import { pageTitle } from '~~/tests/utils/pageTitle'

vi.mock('~/composables/pages/admin/useUsers', () => ({
  default: vi.fn(),
}))

// Shows whether it is mounted, which user the page handed to it once opened,
// and lets a test emit its events
const DialogUser = defineComponent({
  props: {
    modelValue: { type: Boolean, default: false },
    data: { type: Object, default: undefined },
  },
  emits: ['save', 'edit'],
  setup: (props, { emit }) => {
    const save = () => {
      emit('save')
    }
    const edit = () => {
      emit('edit')
    }
    return () =>
      h('div', [
        'user dialog mounted',
        props.modelValue
          ? h('div', { 'data-testid': 'dialog-user' }, [
              props.data ? `edit ${props.data.username}` : 'add',
              h('button', { onClick: save }, 'dialog save'),
              h('button', { onClick: edit }, 'dialog edit'),
            ])
          : null,
      ])
  },
})

interface Permissions {
  isAllowedToAdd?: boolean
  isAllowedToUpdate?: boolean
  isAllowedToDelete?: boolean
  isAllowedToApprove?: boolean
}

const mockUsers = (permissions: Permissions = {}) => {
  const $users = {
    apiList: vi.fn().mockResolvedValue([
      {
        id: 1,
        username: 'admin',
        status: UserStatus.ACTIVE,
        isSuper: true,
        permissionGroupId: 1,
      },
      {
        id: 2,
        username: 'gamer',
        status: UserStatus.ACTIVE,
        isSuper: false,
        permissionGroupId: 2,
      },
    ]),
    apiCreate: vi.fn(),
    apiUpdate: vi.fn(),
    apiDelete: vi.fn().mockResolvedValue({}),
    // Approves every id it gets, like the backend with nobody else at work.
    approve: vi.fn(async (ids: number[]): Promise<number[] | null> => {
      return await Promise.resolve(ids)
    }),
    reject: vi.fn(async (ids: number[]): Promise<number> => {
      return await Promise.resolve(ids.length)
    }),
    statusFilter: ref<UserStatus | null>(null),
    isAllowedToApprove: computed(() => permissions.isAllowedToApprove ?? false),
    isAllowedToList: computed(() => true),
    isAllowedToAdd: computed(() => permissions.isAllowedToAdd ?? false),
    isAllowedToUpdate: computed(() => permissions.isAllowedToUpdate ?? false),
    isAllowedToDelete: computed(() => permissions.isAllowedToDelete ?? false),
  }
  vi.mocked(useUsers).mockReturnValue($users)
  return $users
}

const renderPage = (mocks: Record<string, unknown> = {}) =>
  renderAsyncComponent(Users, {
    global: { stubs: { DialogUser }, mocks },
  })

const getRow = (username: string) => {
  return screen.getByRole('cell', { name: username }).closest('tr')!
}

const deleteGamer = async () => {
  await userEvent.click(within(getRow('gamer')).getByTestId('button-delete'))
  await userEvent.click(
    await screen.findByRole('button', { name: 'form.delete' }),
  )
}

// The cards for a phone repeat every row, so a query of a row looks into the table.
const table = () => within(screen.getByTestId('data-table'))

describe('users page', () => {
  it('should set the page title', async () => {
    mockUsers()

    await renderPage()

    expect(pageTitle()).toBe('menu.system.users')
  })

  it('should show no pagination below the few users of a LAN party', async () => {
    mockUsers()

    await renderPage()

    expect(getRow('gamer')).toBeInTheDocument()
    expect(document.querySelector('.v-data-table-footer')).toBeNull()
  })

  it('should show the translated status of every user', async () => {
    mockUsers()

    await renderPage()

    expect(getRow('gamer')).toHaveTextContent(
      `pages.users.status.${UserStatus.ACTIVE}`,
    )
  })

  it.each([
    [UserStatus.ACTIVE, 'text-green'],
    [UserStatus.REGISTERED, 'text-amber'],
    [UserStatus.BLOCKED, 'text-red'],
  ])('should show the status %s as a chip in %s', async (status, color) => {
    const $users = mockUsers()
    $users.apiList.mockResolvedValue([
      {
        id: 2,
        username: 'gamer',
        status,
        isSuper: false,
        permissionGroupId: 2,
      },
    ])

    await renderPage()

    const chip = within(getRow('gamer')).getByTestId('user-status')
    expect(chip).toHaveTextContent(`pages.users.status.${status}`)
    expect(chip).toHaveClass('v-chip', color)
  })

  it('should show the permission group of every user', async () => {
    useTypes().types.value.permissionGroups = [
      { id: 1, name: 'Admins' },
      { id: 2, name: 'Gamers' },
    ]
    mockUsers()

    await renderPage()

    expect(getRow('admin')).toHaveTextContent('pages.users.superUser')
    expect(getRow('gamer')).toHaveTextContent('Gamers')
  })

  it('should not show any actions without permissions', async () => {
    mockUsers()

    await renderPage()

    expect(table().getByText('gamer')).toBeInTheDocument()
    expect(screen.queryByTestId('button-edit')).not.toBeInTheDocument()
    expect(screen.queryByTestId('button-delete')).not.toBeInTheDocument()
    expect(screen.queryByText('user dialog mounted')).not.toBeInTheDocument()
  })

  it('should show the edit buttons with permission', async () => {
    mockUsers({ isAllowedToUpdate: true })

    await renderPage()

    expect(table().getAllByTestId('button-edit')).toHaveLength(2)
  })

  it('should show the delete buttons with permission, except for super users', async () => {
    mockUsers({ isAllowedToDelete: true })

    await renderPage()

    expect(table().getAllByTestId('button-delete')).toHaveLength(1)
  })

  it('should show the edit button in front of the delete button, and no delete button for super users', async () => {
    mockUsers({ isAllowedToDelete: true, isAllowedToUpdate: true })

    await renderPage()

    expect(
      Array.from(getRow('admin').cells.item(3)!.children).map((button) =>
        button.getAttribute('data-testid'),
      ),
    ).toEqual(['button-edit'])
    expect(
      Array.from(getRow('gamer').cells.item(3)!.children).map((button) =>
        button.getAttribute('data-testid'),
      ),
    ).toEqual(['button-edit', 'button-delete'])
  })

  it.each([
    [{}, false],
    [{ isAllowedToAdd: true }, true],
    [{ isAllowedToUpdate: true }, true],
    [{ isAllowedToDelete: true }, false],
  ])(
    'should mount the user dialog with the permissions %o: %s',
    async (permissions, isMounted) => {
      mockUsers(permissions)

      await renderPage()

      expect(screen.queryByText('user dialog mounted') !== null).toBe(isMounted)
    },
  )

  it('should open an empty dialog to add a user', async () => {
    mockUsers({ isAllowedToAdd: true })
    await renderPage()
    expect(screen.queryByTestId('dialog-user')).not.toBeInTheDocument()

    await userEvent.click(screen.getByTestId('dialog-open-add'))

    expect(screen.getByTestId('dialog-user')).toHaveTextContent('add')
  })

  it('should open the dialog with the user to edit', async () => {
    mockUsers({ isAllowedToUpdate: true })
    await renderPage()

    await userEvent.click(within(getRow('gamer')).getByTestId('button-edit'))

    expect(screen.getByTestId('dialog-user')).toHaveTextContent('edit gamer')
  })

  it.each(['dialog save', 'dialog edit'])(
    'should reload the users after the %s',
    async (button) => {
      const $users = mockUsers({ isAllowedToAdd: true })
      await renderPage()
      await userEvent.click(screen.getByTestId('dialog-open-add'))

      await userEvent.click(screen.getByRole('button', { name: button }))

      expect($users.apiList).toHaveBeenCalledTimes(2)
    },
  )

  it('should name the user and what goes with them in the delete confirmation', async () => {
    mockUsers({ isAllowedToDelete: true })
    await renderPage()

    await userEvent.click(within(getRow('gamer')).getByTestId('button-delete'))

    expect(
      await screen.findByText('pages.users.deleteConfirm'),
    ).toBeInTheDocument()
    expect(useI18n().t).toHaveBeenCalledWith('pages.users.deleteConfirm', {
      name: 'gamer',
    })
    expect(screen.getByText('dialog.confirm.irreversible')).toBeInTheDocument()
  })

  it('should offer a retry instead of an empty list when the users fail to load', async () => {
    const $users = mockUsers()
    $users.apiList.mockResolvedValue(null)

    await renderPage()

    expect(screen.getByTestId('load-failed')).toBeInTheDocument()
    expect(screen.queryByTestId('data-table')).not.toBeInTheDocument()
  })

  it('should delete a user after confirming and reload the users', async () => {
    const $users = mockUsers({ isAllowedToDelete: true })
    await renderPage()

    await deleteGamer()

    expect($users.apiDelete).toHaveBeenCalledExactlyOnceWith(2)
    expect($users.apiList).toHaveBeenCalledTimes(2)
  })

  it('should not reload the users when deleting fails', async () => {
    const $users = mockUsers({ isAllowedToDelete: true })
    $users.apiDelete.mockResolvedValue(null)
    await renderPage()

    await deleteGamer()

    expect($users.apiDelete).toHaveBeenCalledExactlyOnceWith(2)
    expect($users.apiList).toHaveBeenCalledOnce()
  })

  describe('sign-up approval', () => {
    const mockWithSignUp = (permissions: Permissions) => {
      const $users = mockUsers(permissions)
      $users.apiList.mockResolvedValue([
        {
          id: 2,
          username: 'gamer',
          status: UserStatus.ACTIVE,
          isSuper: false,
          permissionGroupId: 2,
        },
        {
          id: 3,
          username: 'newbie',
          status: UserStatus.REGISTERED,
          isSuper: false,
          permissionGroupId: 2,
        },
        {
          id: 4,
          username: 'newer',
          status: UserStatus.REGISTERED,
          isSuper: false,
          permissionGroupId: 2,
        },
      ])
      return $users
    }

    it('shows approve and reject on registered rows only', async () => {
      mockWithSignUp({ isAllowedToApprove: true, isAllowedToDelete: true })

      await renderPage()

      expect(
        within(getRow('newbie')).getByTestId('button-approve'),
      ).toBeVisible()
      expect(
        within(getRow('newbie')).getByTestId('button-reject'),
      ).toBeVisible()
      expect(
        within(getRow('gamer')).queryByTestId('button-approve'),
      ).not.toBeInTheDocument()
      expect(
        within(getRow('gamer')).queryByTestId('button-reject'),
      ).not.toBeInTheDocument()
    })

    it('approve sends the row id and shows the user as active without a reload of its own', async () => {
      const $users = mockWithSignUp({ isAllowedToApprove: true })
      await renderPage()

      await userEvent.click(
        within(getRow('newbie')).getByTestId('button-approve'),
      )

      expect($users.approve).toHaveBeenCalledExactlyOnceWith([3])
      expect(
        within(getRow('newbie')).getByTestId('user-status'),
      ).toHaveTextContent(`pages.users.status.${UserStatus.ACTIVE}`)
      // The live update of the same request reloads the list.
      expect($users.apiList).toHaveBeenCalledOnce()
    })

    it('reloads at once when another admin handled a sign-up first', async () => {
      const $users = mockWithSignUp({ isAllowedToApprove: true })
      $users.approve.mockResolvedValue([])
      await renderPage()

      await userEvent.click(
        within(getRow('newbie')).getByTestId('button-approve'),
      )

      expect($users.apiList).toHaveBeenCalledTimes(2)
    })

    it('select all approves every visible sign-up and clears the selection', async () => {
      const $users = mockWithSignUp({ isAllowedToApprove: true })
      await renderPage()

      // The checkbox in the head of the table selects every row.
      await userEvent.click(table().getAllByRole('checkbox')[0])
      await userEvent.click(screen.getByTestId('users-approve-selected'))

      expect($users.approve).toHaveBeenCalledExactlyOnceWith([3, 4])
      expect(within(getRow('gamer')).getByRole('checkbox')).not.toBeChecked()
    })

    it('keeps the selection when approving fails', async () => {
      const $users = mockWithSignUp({ isAllowedToApprove: true })
      $users.approve.mockResolvedValue(null)
      await renderPage()
      await userEvent.click(within(getRow('newbie')).getByRole('checkbox'))
      await userEvent.click(within(getRow('newer')).getByRole('checkbox'))

      await userEvent.click(screen.getByTestId('users-approve-selected'))

      expect($users.approve).toHaveBeenCalledExactlyOnceWith([3, 4])
      expect(within(getRow('newbie')).getByRole('checkbox')).toBeChecked()
      expect(within(getRow('newer')).getByRole('checkbox')).toBeChecked()
      expect(screen.getByTestId('users-approve-selected')).toBeEnabled()
      expect(getRow('newbie')).toHaveTextContent(
        `pages.users.status.${UserStatus.REGISTERED}`,
      )
    })

    it('bulk approve sends the selected registered ids and is disabled with none selected', async () => {
      const $users = mockWithSignUp({ isAllowedToApprove: true })
      await renderPage()
      const bulk = screen.getByTestId('users-approve-selected')
      expect(bulk).toBeDisabled()

      await userEvent.click(within(getRow('gamer')).getByRole('checkbox'))
      await userEvent.click(within(getRow('newbie')).getByRole('checkbox'))
      await userEvent.click(bulk)

      expect($users.approve).toHaveBeenCalledExactlyOnceWith([3])
    })

    it('bulk approve leaves out selected sign-ups that the filter hides', async () => {
      const $users = mockWithSignUp({ isAllowedToApprove: true })
      await renderPage()
      await userEvent.click(within(getRow('newbie')).getByRole('checkbox'))
      await userEvent.click(within(getRow('newer')).getByRole('checkbox'))
      // the filter hides every sign-up but the selection stays in the table
      $users.statusFilter.value = UserStatus.ACTIVE
      await flushPromises()

      expect(screen.getByTestId('users-approve-selected')).toBeDisabled()
    })

    it('reject asks for confirmation, then deletes', async () => {
      const $users = mockWithSignUp({
        isAllowedToApprove: true,
        isAllowedToDelete: true,
      })
      await renderPage()

      await userEvent.click(
        within(getRow('newbie')).getByTestId('button-reject'),
      )
      expect($users.reject).not.toHaveBeenCalled()
      expect(useI18n().t).toHaveBeenCalledWith('pages.users.rejectConfirm', {
        name: 'newbie',
      })
      await userEvent.click(
        within(await screen.findByRole('dialog')).getByRole('button', {
          name: 'pages.users.reject',
        }),
      )

      expect($users.reject).toHaveBeenCalledExactlyOnceWith([3])
      expect($users.apiDelete).not.toHaveBeenCalled()
      expect($users.apiList).toHaveBeenCalledTimes(2)
    })

    it('reloads when the server refused the rejection, as another admin approved the sign-up meanwhile', async () => {
      const $users = mockWithSignUp({
        isAllowedToApprove: true,
        isAllowedToDelete: true,
      })
      $users.reject.mockResolvedValue(0)
      await renderPage()

      await userEvent.click(
        within(getRow('newbie')).getByTestId('button-reject'),
      )
      await userEvent.click(
        within(await screen.findByRole('dialog')).getByRole('button', {
          name: 'pages.users.reject',
        }),
      )

      expect($users.reject).toHaveBeenCalledExactlyOnceWith([3])
      expect($users.apiList).toHaveBeenCalledTimes(2)
    })

    it('reject selected asks with the count, then rejects the selected sign-ups and reloads', async () => {
      const $users = mockWithSignUp({
        isAllowedToApprove: true,
        isAllowedToDelete: true,
      })
      const t = vi.fn((key: string) => key)
      await renderPage({ $t: t })
      const bulk = screen.getByTestId('users-reject-selected')
      expect(bulk).toBeDisabled()
      await userEvent.click(within(getRow('gamer')).getByRole('checkbox'))
      await userEvent.click(within(getRow('newbie')).getByRole('checkbox'))
      await userEvent.click(within(getRow('newer')).getByRole('checkbox'))

      await userEvent.click(bulk)
      expect(t).toHaveBeenCalledWith(
        'pages.users.rejectSelectedConfirm',
        { count: 2 },
        2,
      )
      expect($users.reject).not.toHaveBeenCalled()
      const dialog = await screen.findByRole('dialog')
      await userEvent.click(
        within(dialog).getByRole('button', {
          name: 'pages.users.rejectSelected',
        }),
      )

      expect($users.reject).toHaveBeenCalledExactlyOnceWith([3, 4])
      expect($users.apiList).toHaveBeenCalledTimes(2)
      expect(within(getRow('newbie')).getByRole('checkbox')).not.toBeChecked()
    })

    it('shows no reject selected without the delete permission', async () => {
      mockWithSignUp({ isAllowedToApprove: true })

      await renderPage()

      expect(
        screen.queryByTestId('users-reject-selected'),
      ).not.toBeInTheDocument()
    })

    it('the pending chip filters to registered', async () => {
      const $users = mockWithSignUp({ isAllowedToApprove: true })
      const t = vi.fn((key: string) => key)
      await renderPage({ $t: t })
      expect(screen.getByTestId('users-pending-chip')).toHaveTextContent(
        'pages.users.pendingCount',
      )
      expect(t).toHaveBeenCalledWith(
        'pages.users.pendingCount',
        { count: 2 },
        2,
      )

      await userEvent.click(screen.getByTestId('users-pending-chip'))

      expect($users.statusFilter.value).toBe(UserStatus.REGISTERED)
      expect(
        screen.queryByRole('cell', { name: 'gamer' }),
      ).not.toBeInTheDocument()
      expect(getRow('newbie')).toBeInTheDocument()
    })
  })

  describe('filters', () => {
    const typeInSearch = async (text: string) => {
      await userEvent.type(
        within(screen.getByTestId('users-search')).getByRole('textbox'),
        text,
      )
    }

    it('should find a user by the username, whatever the case', async () => {
      mockUsers()
      await renderPage()

      await typeInSearch('GAM')

      expect(table().getByRole('cell', { name: 'gamer' })).toBeInTheDocument()
      expect(
        table().queryByRole('cell', { name: 'admin' }),
      ).not.toBeInTheDocument()
    })

    it('should find a user by the nickname', async () => {
      const $users = mockUsers()
      $users.apiList.mockResolvedValue([
        {
          id: 1,
          username: 'admin',
          nickname: null,
          status: UserStatus.ACTIVE,
          isSuper: true,
          permissionGroupId: 1,
        },
        {
          id: 2,
          username: 'gamer',
          nickname: 'Frag Master',
          status: UserStatus.ACTIVE,
          isSuper: false,
          permissionGroupId: 2,
        },
      ])
      await renderPage()

      // the list shows the nickname it found
      expect(table().getByText('Frag Master')).toBeInTheDocument()

      await typeInSearch('frag')

      expect(
        table().getByRole('cell', { name: /^gamer\s*Frag Master$/ }),
      ).toBeInTheDocument()
      expect(
        table().queryByRole('cell', { name: 'admin' }),
      ).not.toBeInTheDocument()
    })

    it('should show the users of the chosen permission group only', async () => {
      useTypes().types.value.permissionGroups = [
        { id: 1, name: 'Admins' },
        { id: 2, name: 'Gamers' },
      ]
      mockUsers()
      await renderPage()

      await userEvent.click(
        screen.getByRole('combobox', {
          name: 'pages.users.table.permissionGroup',
        }),
      )
      await userEvent.click(
        await screen.findByRole('option', { name: 'Gamers' }),
      )

      expect(table().getByRole('cell', { name: 'gamer' })).toBeInTheDocument()
      expect(
        table().queryByRole('cell', { name: 'admin' }),
      ).not.toBeInTheDocument()
    })

    it('should filter by the status the pending chip shares', async () => {
      const $users = mockUsers()
      await renderPage()

      $users.statusFilter.value = UserStatus.BLOCKED
      await flushPromises()

      expect(
        table().queryByRole('cell', { name: 'gamer' }),
      ).not.toBeInTheDocument()
    })
  })

  it('should reload the users on a users update', async () => {
    const $users = mockUsers()
    await renderPage()

    publishLiveUpdate(LiveUpdateTopic.USERS)

    await vi.waitFor(() => {
      expect($users.apiList).toHaveBeenCalledTimes(2)
    })
  })
})

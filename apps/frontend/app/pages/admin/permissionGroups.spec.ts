// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { computed, defineComponent, h } from 'vue'
import { flushPromises } from '@vue/test-utils'
import { screen, within } from '@testing-library/vue'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { publishLiveUpdate } from '~~/tests/utils/liveUpdates'
import userEvent from '@testing-library/user-event'
import { renderAsyncComponent } from '~~/tests/utils/renderComponent'
import useUser from '~/composables/useUser'
import grantPermissions from '~~/tests/utils/grantPermissions'
import useApiCall from '~/composables/utils/useApiCall'
import usePermissionGroups from '~/composables/pages/admin/usePermissionGroups'
import PermissionGroups from './permissionGroups.vue'
import { pageTitle } from '~~/tests/utils/pageTitle'

vi.mock('~/composables/utils/useApiCall')

const { apiList, apiDelete } = vi.hoisted(() => ({
  apiList: vi.fn(),
  apiDelete: vi.fn(),
}))
vi.mock(
  '~/composables/pages/admin/usePermissionGroups',
  async (importOriginal) => {
    const actual =
      await importOriginal<
        typeof import('~/composables/pages/admin/usePermissionGroups')
      >()
    return { default: vi.fn(() => actual.default()) }
  },
)

// Shows whether it is mounted, which group, permissions and attendee permissions the page handed to it once opened,
// and lets a test emit its events
const DialogPermissionGroup = defineComponent({
  props: {
    modelValue: { type: Boolean, default: false },
    data: { type: Object, default: undefined },
    grantablePermissions: { type: Array, default: () => [] },
    attendeeRouteNames: { type: Array, default: () => [] },
  },
  emits: ['save', 'edit', 'update:modelValue'],
  setup: (props, { emit }) => {
    const save = () => {
      emit('save')
    }
    const edit = () => {
      emit('edit')
    }
    const close = () => {
      emit('update:modelValue', false)
    }
    return () =>
      h('div', [
        'permission group dialog mounted',
        props.modelValue
          ? h('div', { 'data-testid': 'dialog-permission-group' }, [
              props.data ? `edit ${props.data.name}` : 'add',
              ` of ${props.grantablePermissions.length} permissions`,
              h(
                'span',
                { 'data-testid': 'dialog-attendee-route-names' },
                props.attendeeRouteNames.join(','),
              ),
              h('button', { onClick: save }, 'dialog save'),
              h('button', { onClick: edit }, 'dialog edit'),
              h('button', { onClick: close }, 'dialog close'),
            ])
          : null,
      ])
  },
})

const grantablePermissions = [
  {
    name: 'pollVote',
    method: 'POST',
    url: '/api/general/poll/:id/vote',
    area: 'generalPoll',
  },
  {
    name: 'timetableCreate',
    method: 'POST',
    url: '/api/gaming/timetable',
    area: 'gamingTimetable',
  },
]

const permissionGroups = [
  { id: 1, name: 'admin', routeNames: [], userCount: 1 },
  // profileUpdate was seeded for a route that does not exist yet
  {
    id: 2,
    name: 'user',
    routeNames: ['pollVote', 'profileUpdate'],
    userCount: 0,
  },
  {
    id: 3,
    name: 'Helpers',
    routeNames: ['pollVote', 'timetableCreate'],
    userCount: 0,
  },
  { id: 5, name: 'tournaments', routeNames: ['timetableCreate'], userCount: 0 },
  { id: 6, name: 'orders', routeNames: [], userCount: 2 },
]

interface Permissions {
  isAllowedToAdd?: boolean
  isAllowedToUpdate?: boolean
  isAllowedToDelete?: boolean
}

const mockPermissionGroups = (permissions: Permissions = {}) => {
  apiList.mockReset().mockResolvedValue({
    permissionGroups,
    grantablePermissions,
  })
  apiDelete.mockReset().mockResolvedValue(true)
  const actual = vi.mocked(usePermissionGroups).getMockImplementation()!
  vi.mocked(usePermissionGroups).mockImplementation(() => ({
    ...actual(),
    apiList,
    apiDelete,
    isAllowedToAdd: computed(() => permissions.isAllowedToAdd ?? false),
    isAllowedToUpdate: computed(() => permissions.isAllowedToUpdate ?? false),
    isAllowedToDelete: computed(() => permissions.isAllowedToDelete ?? false),
  }))
}

const renderPage = () =>
  renderAsyncComponent(PermissionGroups, {
    global: { stubs: { DialogPermissionGroup } },
  })

// The cards for a phone repeat every row, so a query of a row looks into the table.
const table = () => within(screen.getByTestId('data-table'))

const getRow = (name: string) => {
  return table()
    .getByText(name, { selector: '[data-testid="permission-group-name"]' })
    .closest('tr')!
}

const deleteHelpers = async () => {
  await userEvent.click(within(getRow('Helpers')).getByTestId('button-delete'))
  await userEvent.click(
    await screen.findByRole('button', { name: 'form.delete' }),
  )
}

describe('permission groups page', () => {
  it('should set the page title', async () => {
    mockPermissionGroups()

    await renderPage()

    expect(pageTitle()).toBe('menu.system.permissionGroups')
  })

  it('should tell that super users may do everything', async () => {
    mockPermissionGroups()

    await renderPage()

    expect(screen.getByTestId('page-header-content')).toHaveTextContent(
      'pages.permissionGroups.description',
    )
  })

  it('should show the users of every group and how many of the permissions it holds', async () => {
    mockPermissionGroups()

    await renderPage()

    const countsOf = (name: string) =>
      Array.from(getRow(name).cells)
        .slice(1)
        .map((cell) => cell.textContent)
    expect(countsOf('admin')).toEqual(['1', '0 / 2', ''])
    // the permission of the route that does not exist yet is not counted
    expect(countsOf('user')).toEqual(['0', '1 / 2', ''])
    expect(countsOf('Helpers')).toEqual(['0', '2 / 2', ''])
  })

  it('should show no pagination below the few groups', async () => {
    mockPermissionGroups()

    await renderPage()

    expect(getRow('Helpers')).toBeInTheDocument()
    expect(document.querySelector('.v-data-table-footer')).toBeNull()
  })

  it('should not show any actions without permissions', async () => {
    mockPermissionGroups()

    await renderPage()

    expect(table().getByText('Helpers')).toBeInTheDocument()
    expect(screen.queryByTestId('dialog-open-add')).not.toBeInTheDocument()
    expect(screen.queryByTestId('button-edit')).not.toBeInTheDocument()
    expect(screen.queryByTestId('button-delete')).not.toBeInTheDocument()
    expect(
      screen.queryByText('permission group dialog mounted'),
    ).not.toBeInTheDocument()
  })

  describe('view as', () => {
    it('should start a view from a group', async () => {
      mockPermissionGroups()
      grantPermissions('viewAsGroup')
      vi.mocked(useApiCall).mockResolvedValue(null)
      await renderPage()

      await userEvent.click(
        within(getRow('Helpers')).getByTestId('button-view-as'),
      )

      expect(useApiCall).toHaveBeenCalledWith(
        '/authenticate/view-as',
        { method: 'put', body: { permissionGroupId: 3 } },
        'viewAs',
      )
    })

    it('should offer no view of the admin group', async () => {
      mockPermissionGroups()
      grantPermissions('viewAsGroup')

      await renderPage()

      expect(
        within(getRow('admin')).queryByTestId('button-view-as'),
      ).not.toBeInTheDocument()
      expect(table().getAllByTestId('button-view-as')).toHaveLength(4)
    })

    it('should switch the view directly while one is running', async () => {
      mockPermissionGroups()
      useUser().user.value.viewAs = { permissionGroupId: 4, name: 'Cooks' }
      vi.mocked(useApiCall).mockResolvedValue(null)
      await renderPage()

      await userEvent.click(
        within(getRow('Helpers')).getByTestId('button-view-as'),
      )

      expect(useApiCall).toHaveBeenCalledWith(
        '/authenticate/view-as',
        { method: 'put', body: { permissionGroupId: 3 } },
        'viewAs',
      )
    })

    it('should offer no view without the permission', async () => {
      mockPermissionGroups()

      await renderPage()

      expect(screen.queryByTestId('button-view-as')).not.toBeInTheDocument()
    })
  })

  it('should show the edit buttons with permission', async () => {
    mockPermissionGroups({ isAllowedToUpdate: true })

    await renderPage()

    expect(table().getAllByTestId('button-edit')).toHaveLength(5)
  })

  it("should show the description under a predefined group's name, none under another", async () => {
    mockPermissionGroups()

    await renderPage()

    expect(
      within(getRow('tournaments')).getByTestId('permission-group-description'),
    ).toHaveTextContent('pages.permissionGroups.predefined.tournaments')
    expect(
      within(getRow('user')).getByTestId('permission-group-description'),
    ).toHaveTextContent('pages.permissionGroups.predefined.user')
    expect(
      within(getRow('Helpers')).queryByTestId('permission-group-description'),
    ).not.toBeInTheDocument()
  })

  // the backend refuses to delete admin, user and a group with users
  it('should offer delete for an empty staff group but not for admin or user', async () => {
    mockPermissionGroups({ isAllowedToDelete: true })

    await renderPage()

    expect(
      within(getRow('admin')).queryByTestId('button-delete'),
    ).not.toBeInTheDocument()
    expect(
      within(getRow('user')).queryByTestId('button-delete'),
    ).not.toBeInTheDocument()
    expect(
      within(getRow('tournaments')).getByTestId('button-delete'),
    ).toBeInTheDocument()
    expect(
      within(getRow('orders')).queryByTestId('button-delete'),
    ).not.toBeInTheDocument()
    expect(
      within(getRow('Helpers')).getByTestId('button-delete'),
    ).toBeInTheDocument()
  })

  it('should say why a group cannot be deleted where its delete button is missing', async () => {
    mockPermissionGroups({ isAllowedToDelete: true })

    await renderPage()

    const reasonOf = (name: string) =>
      within(getRow(name)).queryByTestId('permission-group-keep-reason')
    expect(reasonOf('admin')).toHaveAttribute(
      'aria-label',
      'pages.permissionGroups.keep.predefined',
    )
    expect(reasonOf('user')).toHaveAttribute(
      'aria-label',
      'pages.permissionGroups.keep.predefined',
    )
    expect(reasonOf('orders')).toHaveAttribute(
      'aria-label',
      'pages.permissionGroups.keep.hasUsers',
    )
    expect(reasonOf('Helpers')).not.toBeInTheDocument()
  })

  it('should give no reason without the permission to delete', async () => {
    mockPermissionGroups()

    await renderPage()

    expect(
      table().queryByTestId('permission-group-keep-reason'),
    ).not.toBeInTheDocument()
  })

  it('should offer a retry when the groups fail to load', async () => {
    mockPermissionGroups()
    apiList.mockReset().mockResolvedValueOnce(null).mockResolvedValue({
      permissionGroups,
      grantablePermissions,
    })

    await renderPage()

    await userEvent.click(screen.getByTestId('load-failed-retry'))

    expect(await screen.findByTestId('data-table')).toBeInTheDocument()
    expect(apiList).toHaveBeenCalledTimes(2)
  })

  it.each([
    [{}, false],
    [{ isAllowedToAdd: true }, true],
    [{ isAllowedToUpdate: true }, true],
    [{ isAllowedToDelete: true }, false],
  ])(
    'should mount the dialog with the permissions %o: %s',
    async (permissions, isMounted) => {
      mockPermissionGroups(permissions)

      await renderPage()

      expect(
        screen.queryByText('permission group dialog mounted') !== null,
      ).toBe(isMounted)
    },
  )

  it('should open an empty dialog with the grantable permissions to add a group', async () => {
    mockPermissionGroups({ isAllowedToAdd: true })
    await renderPage()
    expect(
      screen.queryByTestId('dialog-permission-group'),
    ).not.toBeInTheDocument()

    await userEvent.click(screen.getByTestId('dialog-open-add'))

    expect(screen.getByTestId('dialog-permission-group')).toHaveTextContent(
      'add of 2 permissions',
    )
    expect(screen.getByTestId('dialog-attendee-route-names')).toHaveTextContent(
      'pollVote,profileUpdate',
    )
  })

  it('should open the dialog with the group to edit', async () => {
    mockPermissionGroups({ isAllowedToUpdate: true })
    await renderPage()

    await userEvent.click(within(getRow('Helpers')).getByTestId('button-edit'))

    expect(screen.getByTestId('dialog-permission-group')).toHaveTextContent(
      'edit Helpers of 2 permissions',
    )
    expect(screen.getByTestId('dialog-attendee-route-names')).toHaveTextContent(
      'pollVote,profileUpdate',
    )
  })

  // the group of the attendees holds them itself
  it('should hand the dialog no attendee permissions to edit the group of the attendees', async () => {
    mockPermissionGroups({ isAllowedToUpdate: true })
    await renderPage()

    await userEvent.click(within(getRow('user')).getByTestId('button-edit'))

    expect(screen.getByTestId('dialog-permission-group')).toHaveTextContent(
      'edit user of 2 permissions',
    )
    expect(
      screen.getByTestId('dialog-attendee-route-names'),
    ).toBeEmptyDOMElement()
  })

  it.each(['dialog save', 'dialog edit'])(
    'should reload the groups after the %s',
    async (button) => {
      mockPermissionGroups({ isAllowedToAdd: true })
      await renderPage()
      await userEvent.click(screen.getByTestId('dialog-open-add'))

      await userEvent.click(screen.getByRole('button', { name: button }))

      expect(apiList).toHaveBeenCalledTimes(2)
    },
  )

  it('should name the group in the delete confirmation', async () => {
    mockPermissionGroups({ isAllowedToDelete: true })
    await renderPage()

    await userEvent.click(
      within(getRow('Helpers')).getByTestId('button-delete'),
    )

    expect(
      await screen.findByText('dialog.confirm.textNamed'),
    ).toBeInTheDocument()
    expect(useI18n().t).toHaveBeenCalledWith('dialog.confirm.textNamed', {
      name: 'Helpers',
    })
  })

  it.each([LiveUpdateTopic.PERMISSION_GROUPS, LiveUpdateTopic.USERS])(
    'should load the groups again when %s changes',
    async (topic) => {
      mockPermissionGroups()
      await renderPage()
      apiList.mockResolvedValue({
        permissionGroups: [
          ...permissionGroups,
          { id: 7, name: 'Newcomers', routeNames: [], userCount: 0 },
        ],
        grantablePermissions,
      })

      publishLiveUpdate(topic)

      expect(await table().findByText('Newcomers')).toBeInTheDocument()
    },
  )

  it('should leave the groups alone while the dialog is open and load them once it closes', async () => {
    mockPermissionGroups({ isAllowedToUpdate: true })
    await renderPage()
    await userEvent.click(within(getRow('Helpers')).getByTestId('button-edit'))
    await screen.findByTestId('dialog-permission-group')
    apiList.mockClear()

    publishLiveUpdate(LiveUpdateTopic.PERMISSION_GROUPS)
    publishLiveUpdate(LiveUpdateTopic.USERS)
    await flushPromises()
    expect(apiList).not.toHaveBeenCalled()

    await userEvent.click(screen.getByText('dialog close'))
    await flushPromises()
    expect(apiList).toHaveBeenCalledTimes(1)
  })

  it('should delete a group after confirming and reload the groups', async () => {
    mockPermissionGroups({ isAllowedToDelete: true })
    await renderPage()

    await deleteHelpers()

    expect(apiDelete).toHaveBeenCalledExactlyOnceWith(3)
    expect(apiList).toHaveBeenCalledTimes(2)
  })

  it('should not reload the groups when deleting fails', async () => {
    mockPermissionGroups({ isAllowedToDelete: true })
    apiDelete.mockResolvedValue(null)
    await renderPage()

    await deleteHelpers()

    expect(apiDelete).toHaveBeenCalledExactlyOnceWith(3)
    expect(apiList).toHaveBeenCalledOnce()
  })
})

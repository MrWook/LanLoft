// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, within } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import renderComponent from '~~/tests/utils/renderComponent'
import DialogPermissionGroup from './DialogPermissionGroup.vue'

const { apiCreate, apiUpdate } = vi.hoisted(() => ({
  apiCreate: vi.fn(),
  apiUpdate: vi.fn(),
}))
// the labels and the grouping are the real ones, without translations they are the names
vi.mock(
  '~/composables/pages/admin/usePermissionGroups',
  async (importOriginal) => {
    const actual =
      await importOriginal<
        typeof import('~/composables/pages/admin/usePermissionGroups')
      >()
    return {
      default: () => ({ ...actual.default(), apiCreate, apiUpdate }),
    }
  },
)

const grantablePermissions = [
  {
    name: 'pollVote',
    method: 'POST',
    url: '/api/general/poll/:id/vote',
    area: 'generalPoll',
  },
  {
    name: 'pollCreate',
    method: 'POST',
    url: '/api/general/poll',
    area: 'generalPoll',
  },
  {
    name: 'timetableCreate',
    method: 'POST',
    url: '/api/gaming/timetable',
    area: 'gamingTimetable',
  },
]

// profileUpdate was seeded for a route that does not exist yet
const helpers = {
  id: 5,
  name: 'Helpers',
  routeNames: ['pollCreate', 'profileUpdate'],
  userCount: 0,
}

const renderDialog = (
  data?: typeof helpers,
  attendeeRouteNames: string[] = [],
) =>
  renderComponent(DialogPermissionGroup, {
    props: { modelValue: true, data, grantablePermissions, attendeeRouteNames },
  })

const area = (name: string) => {
  return within(screen.getByTestId(`permission-area-${name}`))
}

const areaCheckbox = (name: string) => {
  return area(name).getByRole('checkbox', {
    name: 'pages.permissionGroups.dialog.allOfArea',
  })
}

describe('DialogPermissionGroup', () => {
  beforeEach(() => {
    apiCreate.mockReset()
    apiUpdate.mockReset()
  })

  it('should show an empty form with the permissions by area in add mode', async () => {
    renderDialog()

    expect(
      await screen.findByText('pages.permissionGroups.dialog.header'),
    ).toBeInTheDocument()
    expect(
      screen.getByLabelText('pages.permissionGroups.dialog.name'),
    ).toHaveValue('')
    expect(
      screen
        .getAllByTestId(/^permission-area-/)
        .map((section) => section.dataset.testid),
    ).toEqual([
      'permission-area-gamingTimetable',
      'permission-area-generalPoll',
    ])
    expect(area('generalPoll').getByLabelText('pollCreate')).not.toBeChecked()
    expect(area('generalPoll').getByLabelText('pollVote')).not.toBeChecked()
    expect(
      area('gamingTimetable').getByLabelText('timetableCreate'),
    ).not.toBeChecked()
    expect(
      screen.getByRole('button', { name: 'form.submit' }),
    ).toBeInTheDocument()
  })

  it('should require a name', async () => {
    renderDialog()

    await userEvent.click(
      await screen.findByRole('button', { name: 'form.submit' }),
    )

    expect(
      await screen.findByText('form.validation.required'),
    ).toBeInTheDocument()
    expect(apiCreate).not.toHaveBeenCalled()
  })

  it('should refuse a name of spaces alone', async () => {
    renderDialog()

    await userEvent.type(
      await screen.findByLabelText('pages.permissionGroups.dialog.name'),
      '   ',
    )
    await userEvent.click(screen.getByRole('button', { name: 'form.submit' }))

    expect(
      await screen.findByText('form.validation.required'),
    ).toBeInTheDocument()
    expect(apiCreate).not.toHaveBeenCalled()
  })

  it('should refuse a name longer than the backend stores', async () => {
    renderDialog()

    const name = await screen.findByLabelText(
      'pages.permissionGroups.dialog.name',
    )
    await userEvent.click(name)
    await userEvent.paste('x'.repeat(192))
    await userEvent.click(screen.getByRole('button', { name: 'form.submit' }))

    expect(
      await screen.findByText('form.validation.maxLength'),
    ).toBeInTheDocument()
    expect(apiCreate).not.toHaveBeenCalled()
  })

  it('should create the group with the checked permissions, emit it and close', async () => {
    apiCreate.mockResolvedValue({ id: 8 })
    const view = renderDialog()

    await userEvent.type(
      await screen.findByLabelText('pages.permissionGroups.dialog.name'),
      'Helpers',
    )
    await userEvent.click(screen.getByLabelText('timetableCreate'))
    await userEvent.click(screen.getByLabelText('pollVote'))
    await userEvent.click(screen.getByRole('button', { name: 'form.submit' }))

    const body = {
      name: 'Helpers',
      routeNames: ['timetableCreate', 'pollVote'],
    }
    expect(apiCreate).toHaveBeenCalledWith(body)
    expect(view.emitted('save')).toEqual([[{ ...body, id: 8 }]])
    expect(view.emitted('update:modelValue')).toEqual([[false]])
    expect(
      screen.getByLabelText('pages.permissionGroups.dialog.name'),
    ).toHaveValue('')
    expect(screen.getByLabelText('pollVote')).not.toBeChecked()
  })

  it('should stay open when creating fails', async () => {
    apiCreate.mockResolvedValue(null)
    const view = renderDialog()

    await userEvent.type(
      await screen.findByLabelText('pages.permissionGroups.dialog.name'),
      'Helpers',
    )
    await userEvent.click(screen.getByRole('button', { name: 'form.submit' }))

    expect(apiCreate).toHaveBeenCalledOnce()
    expect(view.emitted('save')).toBeUndefined()
    expect(view.emitted('update:modelValue')).toBeUndefined()
    expect(
      screen.getByLabelText('pages.permissionGroups.dialog.name'),
    ).toHaveValue('Helpers')
  })

  it('should check all permissions of an area at once, and uncheck them again', async () => {
    renderDialog()
    await screen.findByText('pages.permissionGroups.dialog.header')

    await userEvent.click(areaCheckbox('generalPoll'))

    expect(areaCheckbox('generalPoll')).toBeChecked()
    expect(area('generalPoll').getByLabelText('pollCreate')).toBeChecked()
    expect(area('generalPoll').getByLabelText('pollVote')).toBeChecked()
    expect(screen.getByLabelText('timetableCreate')).not.toBeChecked()

    await userEvent.click(areaCheckbox('generalPoll'))

    expect(areaCheckbox('generalPoll')).not.toBeChecked()
    expect(area('generalPoll').getByLabelText('pollCreate')).not.toBeChecked()
    expect(area('generalPoll').getByLabelText('pollVote')).not.toBeChecked()
  })

  it('should show an area with some of its permissions checked as partly checked', async () => {
    renderDialog()
    await screen.findByText('pages.permissionGroups.dialog.header')

    await userEvent.click(screen.getByLabelText('pollVote'))

    expect(areaCheckbox('generalPoll')).toBePartiallyChecked()
    expect(areaCheckbox('gamingTimetable')).not.toBeChecked()
  })

  it('should check all permissions of a partly checked area', async () => {
    renderDialog()
    await screen.findByText('pages.permissionGroups.dialog.header')
    await userEvent.click(screen.getByLabelText('pollVote'))

    await userEvent.click(areaCheckbox('generalPoll'))

    expect(area('generalPoll').getByLabelText('pollCreate')).toBeChecked()
    expect(area('generalPoll').getByLabelText('pollVote')).toBeChecked()
  })

  it('should prefill the name and the permissions of the group in edit mode', async () => {
    renderDialog(helpers)

    expect(
      await screen.findByText('pages.permissionGroups.dialog.editHeader'),
    ).toBeInTheDocument()
    expect(
      screen.getByLabelText('pages.permissionGroups.dialog.name'),
    ).toHaveValue('Helpers')
    expect(screen.getByLabelText('pollCreate')).toBeChecked()
    expect(screen.getByLabelText('pollVote')).not.toBeChecked()
    expect(
      screen.getByRole('button', { name: 'form.edit' }),
    ).toBeInTheDocument()
  })

  // the backend keeps the permissions that are not grantable, and refuses to grant them
  it('should update the group with its grantable permissions only, emit it and close', async () => {
    apiUpdate.mockResolvedValue(true)
    const view = renderDialog(helpers)

    const nameField = await screen.findByLabelText(
      'pages.permissionGroups.dialog.name',
    )
    await userEvent.clear(nameField)
    await userEvent.type(nameField, 'Orga')
    await userEvent.click(screen.getByLabelText('timetableCreate'))
    await userEvent.click(screen.getByRole('button', { name: 'form.edit' }))

    const body = { name: 'Orga', routeNames: ['pollCreate', 'timetableCreate'] }
    // the group as the list showed it, which the backend compares with the stored one
    const loaded = {
      name: 'Helpers',
      routeNames: ['pollCreate', 'profileUpdate'],
    }
    expect(apiUpdate).toHaveBeenCalledWith(
      5,
      { ...body, loaded },
      expect.any(Function),
    )
    expect(apiCreate).not.toHaveBeenCalled()
    expect(view.emitted('edit')).toEqual([[{ ...body, id: 5 }]])
    expect(view.emitted('update:modelValue')).toEqual([[false]])
  })

  it('should stay open when updating fails', async () => {
    apiUpdate.mockResolvedValue(null)
    const view = renderDialog(helpers)

    await userEvent.click(
      await screen.findByRole('button', { name: 'form.edit' }),
    )

    expect(apiUpdate).toHaveBeenCalledOnce()
    expect(view.emitted('edit')).toBeUndefined()
    expect(view.emitted('update:modelValue')).toBeUndefined()
  })

  it('should close and let the page reload when the group changed meanwhile', async () => {
    apiUpdate.mockImplementation(
      async (_id, _body, onError: (code: unknown) => boolean) => {
        // the toast still shows why
        expect(onError('permissionGroupChanged')).toBe(false)
        return null
      },
    )
    const view = renderDialog(helpers)

    await userEvent.click(
      await screen.findByRole('button', { name: 'form.edit' }),
    )

    expect(view.emitted('edit')).toHaveLength(1)
    expect(view.emitted('update:modelValue')).toEqual([[false]])
  })

  // migrations grant to the predefined groups by their names
  it.each(['user', 'tournaments'])(
    'should lock the name of the predefined group %s',
    async (name) => {
      renderDialog({ ...helpers, name })

      const nameField = await screen.findByLabelText(
        'pages.permissionGroups.dialog.name',
      )
      expect(nameField).toHaveValue(name)
      expect(nameField).toBeDisabled()
      expect(
        screen.getByText('pages.permissionGroups.dialog.predefinedName'),
      ).toBeInTheDocument()
    },
  )

  it('should let any other group be renamed', async () => {
    renderDialog(helpers)

    expect(
      await screen.findByLabelText('pages.permissionGroups.dialog.name'),
    ).toBeEnabled()
    expect(
      screen.queryByText('pages.permissionGroups.dialog.predefinedName'),
    ).not.toBeInTheDocument()
  })

  it('should show the attendee permissions as checked and disabled', async () => {
    renderDialog(helpers, ['pollVote', 'timetableCreate'])

    expect(
      await screen.findByText('pages.permissionGroups.dialog.fromAttendees'),
    ).toBeVisible()
    expect(screen.getByLabelText('pollVote')).toBeChecked()
    expect(screen.getByLabelText('pollVote')).toBeDisabled()
    expect(screen.getByLabelText('pollCreate')).toBeChecked()
    expect(screen.getByLabelText('pollCreate')).toBeEnabled()
    // the area counts them as checked, and has nothing left to check while it holds only them
    expect(areaCheckbox('generalPoll')).toBeChecked()
    expect(areaCheckbox('generalPoll')).toBeEnabled()
    expect(areaCheckbox('gamingTimetable')).toBeChecked()
    expect(areaCheckbox('gamingTimetable')).toBeDisabled()
  })

  it('should not mention the attendee permissions without any', async () => {
    renderDialog(helpers)

    await screen.findByText('pages.permissionGroups.dialog.editHeader')
    expect(
      screen.queryByText('pages.permissionGroups.dialog.fromAttendees'),
    ).not.toBeInTheDocument()
    expect(screen.getByLabelText('pollVote')).toBeEnabled()
  })

  // the group holds them through the attendee group, a row of its own would only duplicate them
  it.each([
    ['as loaded', [], ['timetableCreate']],
    [
      'after checking all of the board area',
      ['generalBoard'],
      ['timetableCreate', 'boardModerate'],
    ],
  ])(
    'should not send the attendee permissions %s',
    async (_, checkedAreas, routeNames) => {
      apiUpdate.mockResolvedValue(true)
      renderComponent(DialogPermissionGroup, {
        props: {
          modelValue: true,
          data: {
            id: 5,
            name: 'tournaments',
            routeNames: ['boardList', 'timetableCreate'],
            userCount: 0,
          },
          grantablePermissions: [
            ...grantablePermissions,
            {
              name: 'boardList',
              method: 'GET',
              url: '/api/general/board',
              area: 'generalBoard',
            },
            {
              name: 'boardModerate',
              method: 'DELETE',
              url: '/api/general/board/:id',
              area: 'generalBoard',
            },
          ],
          attendeeRouteNames: ['boardList', 'pollVote'],
        },
      })
      await screen.findByText('pages.permissionGroups.dialog.editHeader')

      for (const name of checkedAreas) {
        await userEvent.click(areaCheckbox(name))
      }
      await userEvent.click(screen.getByRole('button', { name: 'form.edit' }))

      expect(apiUpdate).toHaveBeenCalledWith(
        5,
        {
          name: 'tournaments',
          routeNames,
          loaded: {
            name: 'tournaments',
            routeNames: ['boardList', 'timetableCreate'],
          },
        },
        expect.any(Function),
      )
    },
  )

  it('should reset the form when the data is removed', async () => {
    const view = renderDialog(helpers)
    const nameField = await screen.findByLabelText(
      'pages.permissionGroups.dialog.name',
    )
    expect(nameField).toHaveValue('Helpers')

    await view.rerender({ modelValue: true, data: undefined })

    expect(nameField).toHaveValue('')
    expect(screen.getByLabelText('pollCreate')).not.toBeChecked()
    expect(
      screen.getByRole('button', { name: 'form.submit' }),
    ).toBeInTheDocument()
  })

  it('should point out a permission that amounts to full admin rights', async () => {
    renderComponent(DialogPermissionGroup, {
      props: {
        modelValue: true,
        grantablePermissions: [
          ...grantablePermissions,
          {
            name: 'settingsExportDatabase',
            method: 'GET',
            url: '/api/admin/settings/export',
            area: 'adminSettings',
          },
        ],
      },
    })

    expect(
      await area('adminSettings').findByText(
        'pages.permissionGroups.dialog.fullAdmin',
      ),
    ).toBeVisible()
    expect(
      area('generalPoll').queryByText(
        'pages.permissionGroups.dialog.fullAdmin',
      ),
    ).toBeNull()
  })

  // The backup holds every user's password hash as the export does.
  it('should point out the backup as full admin rights', async () => {
    renderComponent(DialogPermissionGroup, {
      props: {
        modelValue: true,
        grantablePermissions: [
          ...grantablePermissions,
          {
            name: 'settingsBackup',
            method: 'GET',
            url: '/api/admin/settings/backup',
            area: 'adminSettings',
          },
        ],
      },
    })

    await userEvent.click(await screen.findByLabelText('settingsBackup'))

    expect(screen.getByLabelText('settingsBackup')).toBeChecked()
    expect(
      area('adminSettings').getByText(
        'pages.permissionGroups.dialog.fullAdmin',
      ),
    ).toBeVisible()
  })

  // The page opens the same group again without changing data, which a watch on data alone would miss.
  it('should drop a cancelled edit when the same group opens again', async () => {
    const view = renderDialog(helpers)
    await userEvent.type(
      await screen.findByLabelText('pages.permissionGroups.dialog.name'),
      ' 2',
    )

    await view.rerender({ modelValue: false })
    await view.rerender({ modelValue: true })

    expect(
      await screen.findByLabelText('pages.permissionGroups.dialog.name'),
    ).toHaveValue('Helpers')
  })

  it('should fold the areas until one is opened', async () => {
    renderDialog()

    expect(
      await area('generalPoll').findByLabelText('pollVote'),
    ).not.toBeVisible()
    expect(
      area('generalPoll').getByTestId('area-permission-count'),
    ).toHaveTextContent('0/2')

    await userEvent.click(
      area('generalPoll').getByRole('button', {
        name: 'pages.permissionGroups.dialog.toggleArea',
      }),
    )

    expect(area('generalPoll').getByLabelText('pollVote')).toBeVisible()
    expect(
      area('gamingTimetable').getByLabelText('timetableCreate'),
    ).not.toBeVisible()
  })

  it('should show only the permissions the filter finds, unfolded', async () => {
    renderDialog()

    await userEvent.type(
      await screen.findByLabelText('pages.permissionGroups.dialog.filter'),
      'vote',
    )

    expect(area('generalPoll').getByLabelText('pollVote')).toBeVisible()
    expect(
      area('generalPoll').queryByLabelText('pollCreate'),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByTestId('permission-area-gamingTimetable'),
    ).not.toBeInTheDocument()
  })

  it('should say when the filter finds nothing', async () => {
    renderDialog()

    await userEvent.type(
      await screen.findByLabelText('pages.permissionGroups.dialog.filter'),
      'nothing like this',
    )

    expect(screen.getByTestId('permission-filter-empty')).toBeInTheDocument()
  })

  it('should count the held permissions of an area', async () => {
    renderDialog(helpers)

    expect(
      await area('generalPoll').findByTestId('area-permission-count'),
    ).toHaveTextContent('1/2')
  })
})

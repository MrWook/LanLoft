import { describe, expect, it, vi } from 'vitest'
import useApiCall from '~/composables/utils/useApiCall'
import grantPermissions from '~~/tests/utils/grantPermissions'
import usePermissionGroups from './usePermissionGroups'

vi.mock('~/composables/utils/useApiCall')

type PermissionGroups = ReturnType<typeof usePermissionGroups>

const body = { name: 'Helpers', routeNames: ['timetableCreate'] }

// translates the given keys, like the locale files do
const translate = (labels: Record<string, string>) => {
  const $i18n = useI18n()
  vi.spyOn($i18n, 'te').mockImplementation((key) => key in labels)
  vi.spyOn($i18n, 't').mockImplementation(
    (key: string | number) => labels[String(key)] ?? String(key),
  )
}

describe('usePermissionGroups', () => {
  it('should list the groups and the grantable permissions', async () => {
    const list = {
      permissionGroups: [
        { id: 2, name: 'user', routeNames: ['pollVote'], userCount: 3 },
      ],
      grantablePermissions: [
        {
          name: 'pollVote',
          method: 'POST',
          url: '/api/general/poll/:id/vote',
          area: 'generalPoll',
        },
      ],
    }
    vi.mocked(useApiCall).mockResolvedValue(list)

    expect(await usePermissionGroups().apiList()).toEqual(list)
    expect(useApiCall).toHaveBeenCalledWith('/admin/permission-groups', {})
  })

  it('should list nothing when the request failed', async () => {
    vi.mocked(useApiCall).mockResolvedValue(null)

    expect(await usePermissionGroups().apiList()).toEqual({
      permissionGroups: [],
      grantablePermissions: [],
    })
  })

  // the update hands on the dialog's check for a group that changed meanwhile
  const loadedBody = { ...body, loaded: { name: 'Helpers', routeNames: [] } }
  const onError = () => false

  it.each([
    [
      'create',
      (groups: PermissionGroups) => groups.apiCreate(body),
      ['/admin/permission-groups', { method: 'post', body }],
    ],
    [
      'update',
      (groups: PermissionGroups) => groups.apiUpdate(3, loadedBody, onError),
      [
        '/admin/permission-groups/3',
        { method: 'put', body: loadedBody },
        undefined,
        onError,
      ],
    ],
    [
      'delete',
      (groups: PermissionGroups) => groups.apiDelete(3),
      ['/admin/permission-groups/3', { method: 'delete' }],
    ],
  ])(
    'should %s a group and reload the groups of the user dialogs',
    async (_, request, args) => {
      vi.mocked(useApiCall).mockResolvedValue({ id: 3 })

      expect(await request(usePermissionGroups())).toEqual({ id: 3 })
      expect(useApiCall).toHaveBeenNthCalledWith(1, ...args)
      expect(useApiCall).toHaveBeenNthCalledWith(2, '/types', {
        method: 'get',
      })
    },
  )

  it('should keep the groups of the user dialogs when the change failed', async () => {
    vi.mocked(useApiCall).mockResolvedValue(null)

    expect(await usePermissionGroups().apiDelete(3)).toBeNull()
    expect(useApiCall).toHaveBeenCalledOnce()
  })

  it.each([
    ['isAllowedToAdd', 'permissionGroupsCreate'],
    ['isAllowedToUpdate', 'permissionGroupsEdit'],
    ['isAllowedToDelete', 'permissionGroupsDelete'],
  ] as const)('should grant %s with %s', (permission, routeName) => {
    const groups = usePermissionGroups()

    expect(groups[permission].value).toBe(false)

    grantPermissions(routeName)

    expect(groups[permission].value).toBe(true)
  })

  it('should label a permission and an area with their translation', () => {
    translate({
      'pages.permissionGroups.permissions.pollVote': 'Vote',
      'pages.permissionGroups.areas.generalPoll': 'Polls',
    })
    const groups = usePermissionGroups()

    expect(groups.permissionLabel('pollVote')).toBe('Vote')
    expect(groups.areaLabel('generalPoll')).toBe('Polls')
  })

  it('should label a permission and an area without a translation with their name', () => {
    const groups = usePermissionGroups()

    expect(groups.permissionLabel('profileUpdate')).toBe('profileUpdate')
    expect(groups.areaLabel('generalSeating')).toBe('generalSeating')
  })

  it('should group the permissions by area, both sorted by their labels', () => {
    translate({
      'pages.permissionGroups.areas.generalPoll': 'Polls',
      'pages.permissionGroups.areas.gamingTimetable': 'Timetable',
      'pages.permissionGroups.permissions.pollVote': 'Vote',
      'pages.permissionGroups.permissions.pollCreate': 'Add polls',
      'pages.permissionGroups.permissions.timetableCreate': 'Add events',
    })
    const permission = (name: string, area: string) => ({
      name,
      method: 'POST',
      url: `/api/${name}`,
      area,
    })

    expect(
      usePermissionGroups().groupByArea([
        permission('timetableCreate', 'gamingTimetable'),
        permission('pollVote', 'generalPoll'),
        permission('pollCreate', 'generalPoll'),
      ]),
    ).toEqual([
      {
        area: 'generalPoll',
        label: 'Polls',
        permissions: [
          { name: 'pollCreate', label: 'Add polls' },
          { name: 'pollVote', label: 'Vote' },
        ],
      },
      {
        area: 'gamingTimetable',
        label: 'Timetable',
        permissions: [{ name: 'timetableCreate', label: 'Add events' }],
      },
    ])
  })

  it.each([
    ['user', true],
    ['users', false],
    ['admin', false],
  ])('should tell whether %s is the attendee group: %s', (name, expected) => {
    expect(usePermissionGroups().isAttendeeGroup({ name })).toBe(expected)
  })

  it.each([
    ['admin', true],
    ['user', true],
    ['orga', true],
    ['content', true],
    ['tournaments', true],
    ['orders', true],
    ['entrance', true],
    ['servers', true],
    ['Tournaments', true],
    ['ORGA', true],
    ['Helpers', false],
  ])('should tell whether %s is a predefined group: %s', (name, expected) => {
    expect(usePermissionGroups().isPredefinedGroup({ name })).toBe(expected)
  })

  // the backend keeps admin and user, and the users of a group need another one first
  it.each([
    ['admin', 0, false],
    ['user', 0, false],
    ['Admin', 0, false],
    ['tournaments', 0, true],
    ['tournaments', 2, false],
    ['Helpers', 0, true],
    ['Helpers', 1, false],
  ])(
    'should tell whether %s with %i users may be removed: %s',
    (name, userCount, expected) => {
      expect(
        usePermissionGroups().isRemovableGroup({
          id: 3,
          name,
          routeNames: [],
          userCount,
        }),
      ).toBe(expected)
    },
  )
})

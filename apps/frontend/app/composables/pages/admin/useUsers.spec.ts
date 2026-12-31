import { beforeEach, describe, expect, it, vi } from 'vitest'
import { UserStatus } from '@repo/shared/src/api/userTypes'
import { APPROVE_USERS_MAX } from '@repo/shared/src/api/admin/users/approveUsers.schema'
import useApiCall from '~/composables/utils/useApiCall'
import useToast, { ToastType } from '~/composables/utils/useToast'
import grantPermissions from '~~/tests/utils/grantPermissions'
import useUsers from './useUsers'

vi.mock('~/composables/utils/useApiCall')

type Users = ReturnType<typeof useUsers>

const body = {
  username: 'gamer',
  password: 'secret',
  status: UserStatus.ACTIVE,
  permissionGroupId: 2,
  mustChangePassword: true,
}
const editBody = {
  ...body,
  loaded: {
    status: UserStatus.ACTIVE,
    permissionGroupId: 2,
    mustChangePassword: false,
    isSuper: false,
  },
}

describe('useUsers', () => {
  beforeEach(() => {
    useToast().dismiss()
  })

  it('should list the users', async () => {
    const users = [{ id: 1, username: 'gamer' }]
    vi.mocked(useApiCall).mockResolvedValue(users)

    expect(await useUsers().apiList()).toEqual(users)
    expect(useApiCall).toHaveBeenCalledWith('/admin/users', {})
  })

  it('should resolve null when the request failed', async () => {
    vi.mocked(useApiCall).mockResolvedValue(null)

    expect(await useUsers().apiList()).toBeNull()
  })

  it.each([
    [
      'create',
      (users: Users) => users.apiCreate(body),
      '/admin/users',
      { method: 'post', body },
    ],
    [
      'delete',
      (users: Users) => users.apiDelete(3),
      '/admin/users/3',
      { method: 'delete' },
    ],
  ])('should %s a user', async (_, request, url, options) => {
    vi.mocked(useApiCall).mockResolvedValue({ id: 3 })

    expect(await request(useUsers())).toEqual({ id: 3 })
    expect(useApiCall).toHaveBeenCalledWith(url, options)
  })

  it('should tell that an edit was saved', async () => {
    vi.mocked(useApiCall).mockResolvedValue({})

    expect(await useUsers().apiUpdate(3, editBody)).toBe('saved')
    expect(useApiCall).toHaveBeenCalledWith(
      '/admin/users/3',
      { method: 'put', body: editBody },
      undefined,
      expect.any(Function),
    )
  })

  it.each([
    ['userChanged', 'userChanged'],
    ['usernameTaken', 'failed'],
  ])('should tell a refused edit with %s apart', async (code, expected) => {
    vi.mocked(useApiCall).mockImplementation(
      async (_url, _options, _messagePath, onError) => {
        onError?.(code)
        return null
      },
    )

    expect(await useUsers().apiUpdate(3, editBody)).toBe(expected)
  })

  it('should approve users in one request and tell how many', async () => {
    vi.mocked(useApiCall).mockResolvedValue({ approved: [3, 4] })

    expect(await useUsers().approve([3, 4])).toEqual([3, 4])

    expect(useApiCall).toHaveBeenCalledExactlyOnceWith(
      '/admin/users/approve',
      { method: 'post', body: { userIds: [3, 4] } },
      'pages.users.approveMessage',
    )
    expect(useToast().type.value).toBe(ToastType.SUCCESS)
    expect(useNuxtApp().$i18n.t).toHaveBeenCalledWith(
      'pages.users.approveMessage.approved',
      { count: 2 },
      2,
    )
  })

  it('should not report a success when nobody was left to approve', async () => {
    vi.mocked(useApiCall).mockResolvedValue({ approved: [] })

    expect(await useUsers().approve([3])).toEqual([])

    expect(useToast().type.value).toBe(ToastType.INFO)
    expect(useToast().message.value).toBe('pages.users.approveMessage.none')
  })

  it('should send more sign-ups than one request takes in batches', async () => {
    const ids = Array.from({ length: APPROVE_USERS_MAX + 1 }, (_, i) => i + 1)
    vi.mocked(useApiCall)
      .mockResolvedValueOnce({ approved: ids.slice(0, APPROVE_USERS_MAX) })
      .mockResolvedValueOnce({ approved: [APPROVE_USERS_MAX + 1] })

    expect(await useUsers().approve(ids)).toEqual(ids)

    expect(useApiCall).toHaveBeenCalledTimes(2)
    expect(
      vi.mocked(useApiCall).mock.calls.map(([, options]) => options.body),
    ).toEqual([
      { userIds: ids.slice(0, APPROVE_USERS_MAX) },
      { userIds: [APPROVE_USERS_MAX + 1] },
    ])
  })

  it('should answer null without a toast of its own when a request fails', async () => {
    vi.mocked(useApiCall).mockResolvedValue(null)

    expect(await useUsers().approve([3])).toBeNull()

    expect(useToast().active.value).toBe(false)
  })

  it('should send nothing when no user is to be approved', async () => {
    expect(await useUsers().approve([])).toEqual([])

    expect(useApiCall).not.toHaveBeenCalled()
  })

  it('should reject each sign-up on its own and tell how many in one toast', async () => {
    vi.mocked(useApiCall)
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({})

    expect(await useUsers().reject([3, 4, 5])).toBe(2)

    expect(vi.mocked(useApiCall).mock.calls).toEqual(
      [3, 4, 5].map((id) => [
        `/admin/users/${id}`,
        { method: 'delete', query: { pendingOnly: true } },
        'pages.users.rejectMessage',
      ]),
    )
    expect(useToast().type.value).toBe(ToastType.SUCCESS)
    expect(useNuxtApp().$i18n.t).toHaveBeenCalledWith(
      'pages.users.rejectMessage.rejected',
      { count: 2 },
      2,
    )
  })

  it('should show no success when no sign-up was rejected', async () => {
    vi.mocked(useApiCall).mockResolvedValue(null)

    expect(await useUsers().reject([3])).toBe(0)

    expect(useToast().active.value).toBe(false)
  })

  it('should filter by status, unfiltered at first', () => {
    const users = useUsers()
    expect(users.statusFilter.value).toBeNull()
  })

  it.each([
    ['isAllowedToList', 'usersList'],
    ['isAllowedToAdd', 'usersCreate'],
    ['isAllowedToUpdate', 'usersEdit'],
    ['isAllowedToDelete', 'usersDelete'],
    ['isAllowedToApprove', 'usersApprove'],
  ] as const)('should grant %s with %s', (permission, routeName) => {
    const users = useUsers()

    expect(users[permission].value).toBe(false)

    grantPermissions(routeName)

    expect(users[permission].value).toBe(true)
  })
})

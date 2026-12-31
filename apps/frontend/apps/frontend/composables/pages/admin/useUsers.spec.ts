import { describe, expect, it, vi } from 'vitest'
import { UserStatus } from '@repo/shared/src/api/typeList.schema'
import useApiCall from '~/composables/utils/useApiCall'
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

describe('useUsers', () => {
  it('should list the users', async () => {
    const users = [{ id: 1, username: 'gamer' }]
    vi.mocked(useApiCall).mockResolvedValue(users)

    expect(await useUsers().apiList()).toEqual(users)
    expect(useApiCall).toHaveBeenCalledWith('/admin/users', {})
  })

  it('should list no users when the request failed', async () => {
    vi.mocked(useApiCall).mockResolvedValue(null)

    expect(await useUsers().apiList()).toEqual([])
  })

  it.each([
    [
      'create',
      (users: Users) => users.apiCreate(body),
      '/admin/users',
      { method: 'post', body },
    ],
    [
      'update',
      (users: Users) => users.apiUpdate(3, body),
      '/admin/users/3',
      { method: 'put', body },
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

  it('should approve users in one request', async () => {
    vi.mocked(useApiCall).mockResolvedValue({ approved: [3, 4] })

    await useUsers().approve([3, 4])

    expect(useApiCall).toHaveBeenCalledWith('/admin/users/approve', {
      method: 'post',
      body: { userIds: [3, 4] },
    })
  })

  it('should send nothing when no user is to be approved', async () => {
    vi.mocked(useApiCall).mockClear()

    await useUsers().approve([])

    expect(useApiCall).not.toHaveBeenCalled()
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

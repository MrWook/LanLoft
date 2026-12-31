import { describe, expect, it, vi } from 'vitest'
import { UserStatus } from '@repo/shared/src/api/typeList.schema'
import useApiCall from '~/composables/utils/useApiCall'
import useTypes from './useTypes'

vi.mock('~/composables/utils/useApiCall')

const permissionGroups = [
  { id: 1, name: 'Admin' },
  { id: 2, name: 'Orga' },
]

describe('useTypes', () => {
  it('should start with every user status and no permission groups', () => {
    expect(useTypes().types.value).toEqual({
      permissionGroups: [],
      userStatus: Object.values(UserStatus),
    })
  })

  it('should load the permission groups', async () => {
    vi.mocked(useApiCall).mockResolvedValue({ permissionGroups })
    const { types, getTypes } = useTypes()

    await getTypes()

    expect(useApiCall).toHaveBeenCalledWith('/types', { method: 'get' })
    expect(types.value.permissionGroups).toEqual(permissionGroups)
  })

  it('should keep the permission groups when the request failed', async () => {
    vi.mocked(useApiCall).mockResolvedValue(null)
    const { types, getTypes } = useTypes()

    await getTypes()

    expect(types.value.permissionGroups).toEqual([])
  })

  it.each([
    [2, 'Orga'],
    [99, ''],
  ])('should name the permission group %i "%s"', (id, name) => {
    const { types, getPermissionName } = useTypes()
    types.value.permissionGroups = permissionGroups

    expect(getPermissionName(id)).toBe(name)
  })
})

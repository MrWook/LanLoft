import useApiCall from '~/composables/utils/useApiCall'
import type { TypeListPayload } from '@lan-loft/backend/src/routes/typeList.route'
import { UserStatus } from '@repo/shared/src/db/schema/users'

export default () => {
  const types = useState<TypeListPayload>('types', () => {
    return {
      permissionGroups: [],
      userStatus: Object.values(UserStatus),
    }
  })
  const getTypes = async () => {
    const apiConfig = {
      route: '/types',
      method: 'get' as const,
    }

    const response = await useApiCall<TypeListPayload>(apiConfig.route, {
      method: apiConfig.method,
    })
    if (response) {
      types.value.permissionGroups = response.permissionGroups
    }
  }

  const getPermissionName = (id: number) => {
    const permission = types.value.permissionGroups.find(
      (item) => item.id === id,
    )
    return permission ? permission.name : ''
  }

  return {
    types,
    getTypes,
    getPermissionName,
  }
}

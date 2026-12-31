import useApiCall from '~/composables/utils/useApiCall'
import type { TypeListPayloadSchema } from '@repo/shared/src/api/typeList.schema'
import { UserStatus } from '@repo/shared/src/api/userTypes'

export interface TypeList {
  permissionGroups: TypeListPayloadSchema['permissionGroups']
  userStatus: UserStatus[]
}

export default () => {
  const types = useState<TypeList>('types', () => {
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

    const response = await useApiCall<TypeListPayloadSchema>(apiConfig.route, {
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

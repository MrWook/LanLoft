import useApiCall from '~/composables/utils/useApiCall'
import { type LooseObject } from '~/types'

export interface PermissionGroup {
  id: number
  name: string
}
export interface UserStatus {
  id: number
  name: string
}
export interface Types {
  permissionGroups: PermissionGroup[]
  userStatus: UserStatus[]
}
export default () => {
  const types = useState<Types>('types', () => {
    return {
      permissionGroups: [],
      userStatus: [],
    }
  })
  const getTypes = async () => {
    const apiConfig = {
      route: '/types',
      method: 'get' as const,
    }

    const response = await useApiCall<Types>(apiConfig.route, {
      method: apiConfig.method,
    })
    if (response) {
      types.value.permissionGroups = response.permissionGroups
      types.value.userStatus = response.userStatus
    }
  }

  const findById = (array: LooseObject[], id: number) => {
    return array.find((item) => item.id === id)
  }
  const getPermissionName = (id: number) => {
    const permission = findById(types.value.permissionGroups, id)
    return permission ? permission.name : ''
  }
  const getUserStatus = (id: number) => {
    const userStatus = findById(types.value.userStatus, id)
    return userStatus ? userStatus.name : ''
  }

  return {
    types,
    getTypes,
    getPermissionName,
    getUserStatus,
  }
}

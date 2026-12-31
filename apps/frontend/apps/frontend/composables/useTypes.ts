import useApiCall from '~/composables/utils/useApiCall'
import type { LooseObject } from '~/types'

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

const state = reactive<Types>({
  permissionGroups: [],
  userStatus: [],
})

export default () => {
  const getTypes = async () => {
    const apiConfig = {
      route: '/types',
      method: 'get' as const,
    }

    const response = await useApiCall<Types>(apiConfig.route, {
      method: apiConfig.method,
    })
    if (response) {
      state.permissionGroups = response.permissionGroups
      state.userStatus = response.userStatus
    }
  }

  const findById = (array: LooseObject[], id: number) => {
    return array.find((item) => item.id === id)
  }
  const getPermissionName = (id: number) => {
    const permission = findById(state.permissionGroups, id)
    return permission ? permission.name : ''
  }
  const getUserStatus = (id: number) => {
    const userStatus = findById(state.userStatus, id)
    return userStatus ? userStatus.name : ''
  }

  return {
    ...toRefs(state),
    getTypes,
    getPermissionName,
    getUserStatus,
  }
}

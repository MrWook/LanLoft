import useApiCall from '~/composables/utils/useApiCall'
import { type ApiAddResponse } from '~/types'
import usePermissions from '~/composables/usePermissions'
import type {
  ListUserEntry,
  ListUsersPayload,
} from '@repo/shared/src/db/schema/users'

export default function useUsers() {
  const apiBasePath = '/admin/users'

  const apiList = async () => {
    // try {
    //   const users = await useApiCall<ListUsersPayload>(apiBasePath, {})
    //   return users
    // } catch (error) {
    //   console.error('HELLO_MY_FRIND', error)
    //   return []
    // }
    return []
  }

  const apiCreate = async (body: Omit<ListUserEntry, 'id'>) => {
    return await useApiCall<ApiAddResponse>(apiBasePath, {
      method: 'post',
      body,
    })
  }

  const apiUpdate = async (id: number, body: Omit<ListUserEntry, 'id'>) => {
    return await useApiCall(`${apiBasePath}/${id}`, {
      method: 'put',
      body,
    })
  }
  const apiDelete = async (id: number) => {
    return await useApiCall(`${apiBasePath}/${id}`, {
      method: 'delete',
    })
  }

  const $permissions = usePermissions()
  const isAllowedToUpdate = computed(() => {
    return $permissions.checkPermissionByRouteName('usersEdit')
  })
  const isAllowedToDelete = computed(() => {
    return $permissions.checkPermissionByRouteName('usersDelete')
  })
  const isAllowedToAdd = computed(() => {
    return $permissions.checkPermissionByRouteName('usersCreate')
  })

  return {
    apiList,
    apiCreate,
    apiUpdate,
    apiDelete,
    isAllowedToUpdate,
    isAllowedToDelete,
    isAllowedToAdd,
  }
}

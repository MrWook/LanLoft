import { ref } from 'vue'
import useApiCall from '~/composables/utils/useApiCall'
import usePermissions from '~/composables/usePermissions'
import { type ListUserPayloadSchema } from '@repo/shared/src/api/admin/users/listUser.schema'
import {
  type CreateUserBodySchema,
  type CreateUserPayloadSchema,
} from '@repo/shared/src/api/admin/users/createUser.schema'
import {
  type EditUserBodySchema,
  type EditUserPayloadSchema,
} from '@repo/shared/src/api/admin/users/editUser.schema'
import { type RemoveUserPayloadSchema } from '@repo/shared/src/api/admin/users/removeUser.schema'

import { type ApproveUsersPayloadSchema } from '@repo/shared/src/api/admin/users/approveUsers.schema'
import { type UserStatus } from '@repo/shared/src/api/typeList.schema'

export default function useUsers() {
  const apiBasePath = '/admin/users'

  const apiList = async (): Promise<ListUserPayloadSchema> => {
    const response = await useApiCall<ListUserPayloadSchema>(apiBasePath, {})
    if (!response) {
      return []
    }
    return response
  }

  const apiCreate = async (body: CreateUserBodySchema) => {
    return await useApiCall<CreateUserPayloadSchema>(apiBasePath, {
      method: 'post',
      body,
    })
  }

  const apiUpdate = async (id: number, body: EditUserBodySchema) => {
    return await useApiCall<EditUserPayloadSchema>(`${apiBasePath}/${id}`, {
      method: 'put',
      body,
    })
  }
  const apiDelete = async (id: number) => {
    return await useApiCall<RemoveUserPayloadSchema>(`${apiBasePath}/${id}`, {
      method: 'delete',
    })
  }

  const approve = async (ids: number[]) => {
    if (ids.length === 0) {
      return
    }
    await useApiCall<ApproveUsersPayloadSchema>(`${apiBasePath}/approve`, {
      method: 'post',
      body: { userIds: ids },
    })
  }

  // lives in the composable so the chip of the page and its table agree
  const statusFilter = ref<UserStatus | null>(null)

  const $permissions = usePermissions()
  const isAllowedToList = computed(() => {
    return $permissions.checkPermissionByRouteName('usersList')
  })
  const isAllowedToUpdate = computed(() => {
    return $permissions.checkPermissionByRouteName('usersEdit')
  })
  const isAllowedToDelete = computed(() => {
    return $permissions.checkPermissionByRouteName('usersDelete')
  })
  const isAllowedToApprove = computed(() => {
    return $permissions.checkPermissionByRouteName('usersApprove')
  })
  const isAllowedToAdd = computed(() => {
    return $permissions.checkPermissionByRouteName('usersCreate')
  })

  return {
    apiList,
    apiCreate,
    apiUpdate,
    apiDelete,
    approve,
    statusFilter,
    isAllowedToList,
    isAllowedToUpdate,
    isAllowedToDelete,
    isAllowedToAdd,
    isAllowedToApprove,
  }
}

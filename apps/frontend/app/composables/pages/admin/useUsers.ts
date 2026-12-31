import { ref } from 'vue'
import useApiCall from '~/composables/utils/useApiCall'
import useToast from '~/composables/utils/useToast'
import usePermissions from '~/composables/usePermissions'
import type { ListUserPayloadSchema } from '@repo/shared/src/api/admin/users/listUser.schema'
import type {
  CreateUserBodySchema,
  CreateUserPayloadSchema,
} from '@repo/shared/src/api/admin/users/createUser.schema'
import type {
  EditUserBodySchema,
  EditUserPayloadSchema,
} from '@repo/shared/src/api/admin/users/editUser.schema'
import type {
  RemoveUserPayloadSchema,
  RemoveUserQuerySchema,
} from '@repo/shared/src/api/admin/users/removeUser.schema'
import {
  APPROVE_USERS_MAX,
  type ApproveUsersPayloadSchema,
} from '@repo/shared/src/api/admin/users/approveUsers.schema'
import type { UserStatus } from '@repo/shared/src/api/userTypes'

export default function useUsers() {
  const apiBasePath = '/admin/users'

  // null when the request failed, so the page keeps the users it shows (useLastLoaded)
  const apiList = async () => {
    return await useApiCall<ListUserPayloadSchema>(apiBasePath, {})
  }

  const apiCreate = async (body: CreateUserBodySchema) => {
    return await useApiCall<CreateUserPayloadSchema>(apiBasePath, {
      method: 'post',
      body,
    })
  }

  // An edit refused because the user changed since the dialog opened (another admin came first) says so, so the
  // dialog can close and the list reload with the current state.
  const apiUpdate = async (
    id: number,
    body: EditUserBodySchema,
  ): Promise<'saved' | 'failed' | 'userChanged'> => {
    // TypeScript doesn't see the callback set a let and would keep it narrowed to false, so the flag sits in an object
    const refusal = { isUserChanged: false }
    const result = await useApiCall<EditUserPayloadSchema>(
      `${apiBasePath}/${id}`,
      { method: 'put', body },
      undefined,
      (code) => {
        refusal.isUserChanged = code === 'userChanged'
        return false
      },
    )
    if (result) {
      return 'saved'
    }
    return refusal.isUserChanged ? 'userChanged' : 'failed'
  }
  const apiDelete = async (id: number) => {
    return await useApiCall<RemoveUserPayloadSchema>(`${apiBasePath}/${id}`, {
      method: 'delete',
    })
  }

  // Rejecting deletes each sign-up on its own, as the delete route takes one user. The message path has no success
  // text, so one toast counts them all instead of one per account. Resolves how many were rejected. pendingOnly keeps
  // an account that another admin approved meanwhile: the server refuses it with userNotPending.
  const reject = async (ids: number[]) => {
    let rejected = 0
    const query: RemoveUserQuerySchema = { pendingOnly: true }
    for (const id of ids) {
      const result = await useApiCall<RemoveUserPayloadSchema>(
        `${apiBasePath}/${id}`,
        { method: 'delete', query },
        'pages.users.rejectMessage',
      )
      if (result) {
        rejected++
      }
    }
    if (rejected > 0) {
      const { $i18n } = useNuxtApp()
      useToast().success(
        $i18n.t(
          'pages.users.rejectMessage.rejected',
          { count: rejected },
          rejected,
        ),
      )
    }
    return rejected
  }

  // Resolves the ids that were approved, or null when a request failed. A selection longer than the schema allows is
  // sent in batches, one after the other.
  const approve = async (ids: number[]) => {
    if (ids.length === 0) {
      return []
    }
    const approved: number[] = []
    for (let start = 0; start < ids.length; start += APPROVE_USERS_MAX) {
      // The message path has no success text, as only the answer tells whether anyone was approved.
      const result = await useApiCall<ApproveUsersPayloadSchema>(
        `${apiBasePath}/approve`,
        {
          method: 'post',
          body: { userIds: ids.slice(start, start + APPROVE_USERS_MAX) },
        },
        'pages.users.approveMessage',
      )
      if (!result) {
        return null
      }
      approved.push(...result.approved)
    }
    // Another admin may have approved or rejected the selection first, which a success would misreport.
    const { $i18n } = useNuxtApp()
    if (approved.length > 0) {
      useToast().success(
        $i18n.t(
          'pages.users.approveMessage.approved',
          { count: approved.length },
          approved.length,
        ),
      )
    } else {
      useToast().info($i18n.t('pages.users.approveMessage.none'))
    }
    return approved
  }

  // It lives in the composable, so the chip of the page and its table agree.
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
    reject,
    statusFilter,
    isAllowedToList,
    isAllowedToUpdate,
    isAllowedToDelete,
    isAllowedToAdd,
    isAllowedToApprove,
  }
}

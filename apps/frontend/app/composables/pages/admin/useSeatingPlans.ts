import useApiCall from '~/composables/utils/useApiCall'
import usePermissions from '~/composables/usePermissions'
import type { ListSeatingPlansPayloadSchema } from '@repo/shared/src/api/admin/seating/listSeatingPlans.schema'
import type { GetSeatingPlanPayloadSchema } from '@repo/shared/src/api/admin/seating/getSeatingPlan.schema'
import type {
  CreateSeatingPlanBodySchema,
  CreateSeatingPlanPayloadSchema,
} from '@repo/shared/src/api/admin/seating/createSeatingPlan.schema'
import type { EditSeatingPlanBodySchema } from '@repo/shared/src/api/admin/seating/editSeatingPlan.schema'

export default function useSeatingPlans() {
  const apiBasePath = '/admin/seating'
  // success texts that say what happened to the seats
  const messagePath = 'pages.seatingAdmin.messages'

  // null when the request failed, so the page keeps the plans it shows (useLastLoaded)
  const apiList = async () => {
    return await useApiCall<ListSeatingPlansPayloadSchema>(apiBasePath, {})
  }

  const apiGet = async (id: number, onError?: (code: unknown) => boolean) => {
    return await useApiCall<GetSeatingPlanPayloadSchema>(
      `${apiBasePath}/${id}`,
      {},
      undefined,
      onError,
    )
  }

  const apiCreate = async (body: CreateSeatingPlanBodySchema) => {
    return await useApiCall<CreateSeatingPlanPayloadSchema>(apiBasePath, {
      method: 'post',
      body,
    })
  }

  const apiEdit = async (
    id: number,
    body: EditSeatingPlanBodySchema,
    onError?: (code: unknown) => boolean,
  ) => {
    return await useApiCall<true>(
      `${apiBasePath}/${id}`,
      { method: 'put', body },
      undefined,
      onError,
    )
  }

  const apiDelete = async (id: number) => {
    return await useApiCall<true>(`${apiBasePath}/${id}`, {
      method: 'delete',
    })
  }

  // the plan the attendees see from now on, with every seat free
  const apiActivate = async (id: number) => {
    return await useApiCall<true>(
      `${apiBasePath}/${id}/activate`,
      { method: 'post' },
      `${messagePath}.activate`,
    )
  }

  // frees every seat of the active plan, e.g. before the next party
  const apiClear = async () => {
    return await useApiCall<true>(
      `${apiBasePath}/clear`,
      { method: 'post' },
      `${messagePath}.clear`,
    )
  }

  const $permissions = usePermissions()
  const isAllowedToList = computed(() => {
    return $permissions.checkPermissionByRouteName('seatingPlansList')
  })
  const isAllowedToGet = computed(() => {
    return $permissions.checkPermissionByRouteName('seatingPlanGet')
  })
  const isAllowedToAdd = computed(() => {
    return $permissions.checkPermissionByRouteName('seatingPlanCreate')
  })
  const isAllowedToEdit = computed(() => {
    return $permissions.checkPermissionByRouteName('seatingPlanEdit')
  })
  const isAllowedToDelete = computed(() => {
    return $permissions.checkPermissionByRouteName('seatingPlanDelete')
  })
  const isAllowedToActivate = computed(() => {
    return $permissions.checkPermissionByRouteName('seatingPlanActivate')
  })
  const isAllowedToClear = computed(() => {
    return $permissions.checkPermissionByRouteName('seatingClear')
  })

  return {
    apiList,
    apiGet,
    apiCreate,
    apiEdit,
    apiDelete,
    apiActivate,
    apiClear,
    isAllowedToList,
    isAllowedToGet,
    isAllowedToAdd,
    isAllowedToEdit,
    isAllowedToDelete,
    isAllowedToActivate,
    isAllowedToClear,
  }
}

import useApiCall from '~/composables/utils/useApiCall'
import { type ApiAddResponse } from '~/types'
import type { TimetableEntry } from '@repo/shared/src/db/schema/independent/timetable'
import usePermissions from '~/composables/usePermissions'
import { type ListTimetablePayloadSchema } from '@repo/shared/src/api/gaming/timetable/listTimetable.schema'

export default function useTimetable() {
  const apiBasePath = '/gaming/timetable'

  const apiList = async () => {
    return await useApiCall<ListTimetablePayloadSchema>(apiBasePath, {})
  }

  const apiCreate = async (body: Omit<TimetableEntry, 'id'>) => {
    return await useApiCall<ApiAddResponse>(apiBasePath, {
      method: 'post',
      body,
    })
  }

  const apiUpdate = async (id: number, body: Omit<TimetableEntry, 'id'>) => {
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
    return $permissions.checkPermissionByRouteName('timetableEdit')
  })
  const isAllowedToDelete = computed(() => {
    return $permissions.checkPermissionByRouteName('timetableDelete')
  })
  const isAllowedToAdd = computed(() => {
    return $permissions.checkPermissionByRouteName('timetableCreate')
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

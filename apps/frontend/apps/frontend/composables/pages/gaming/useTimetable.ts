import useApiCall from '~/composables/utils/useApiCall'
import usePermissions from '~/composables/usePermissions'
import {
  type ListTimetablePayloadSchema,
  type TimetableEntry,
} from '@repo/shared/src/api/gaming/timetable/listTimetable.schema'
import { type CreateTimetablePayloadSchema } from '@repo/shared/src/api/gaming/timetable/createTimetable.schema'
import { type EditTimetablePayloadSchema } from '@repo/shared/src/api/gaming/timetable/editTimetable.schema'
import { type RemoveTimetableParamsSchema } from '@repo/shared/src/api/gaming/timetable/removeTimetable.schema'

export default function useTimetable() {
  const apiBasePath = '/gaming/timetable'

  const apiList = async () => {
    return await useApiCall<ListTimetablePayloadSchema>(apiBasePath, {})
  }

  const apiCreate = async (body: Omit<TimetableEntry, 'id'>) => {
    return await useApiCall<CreateTimetablePayloadSchema>(apiBasePath, {
      method: 'post',
      body,
    })
  }

  const apiUpdate = async (id: number, body: Omit<TimetableEntry, 'id'>) => {
    return await useApiCall<EditTimetablePayloadSchema>(
      `${apiBasePath}/${id}`,
      {
        method: 'put',
        body,
      },
    )
  }
  const apiDelete = async (id: number) => {
    return await useApiCall<RemoveTimetableParamsSchema>(
      `${apiBasePath}/${id}`,
      {
        method: 'delete',
      },
    )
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

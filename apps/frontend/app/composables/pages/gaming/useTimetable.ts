import useApiCall from '~/composables/utils/useApiCall'
import usePermissions from '~/composables/usePermissions'
import {
  isTimetableActivity,
  type ListTimetablePayloadSchema,
  type TimetableActivity,
} from '@repo/shared/src/api/gaming/timetable/listTimetable.schema'
import type {
  CreateTimetableBodySchema,
  CreateTimetablePayloadSchema,
} from '@repo/shared/src/api/gaming/timetable/createTimetable.schema'
import type {
  EditTimetableBodySchema,
  EditTimetablePayloadSchema,
} from '@repo/shared/src/api/gaming/timetable/editTimetable.schema'
import type { ListTimetableRemindersPayloadSchema } from '@repo/shared/src/api/gaming/timetable/listTimetableReminders.schema'
import type { RemoveTimetableParamsSchema } from '@repo/shared/src/api/gaming/timetable/removeTimetable.schema'

export default function useTimetable() {
  const apiBasePath = '/gaming/timetable'

  // The list also holds the starts of the tournaments, which the pages don't show yet, so they get the entries only
  const apiList = async (): Promise<TimetableActivity[] | null> => {
    const payload = await useApiCall<ListTimetablePayloadSchema>(
      apiBasePath,
      {},
    )
    return payload ? payload.filter(isTimetableActivity) : null
  }

  const apiCreate = async (body: CreateTimetableBodySchema) => {
    return await useApiCall<CreateTimetablePayloadSchema>(apiBasePath, {
      method: 'post',
      body,
    })
  }

  // The error handler lets the dialog close on an entry that changed meanwhile.
  const apiUpdate = async (
    id: number,
    body: EditTimetableBodySchema,
    onError?: (code: unknown) => boolean,
  ) => {
    return await useApiCall<EditTimetablePayloadSchema>(
      `${apiBasePath}/${id}`,
      {
        method: 'put',
        body,
      },
      undefined,
      onError,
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

  const apiListReminders = async () => {
    return await useApiCall<ListTimetableRemindersPayloadSchema>(
      `${apiBasePath}/reminders`,
      {},
    )
  }

  const apiRemind = async (id: number, remind: boolean) => {
    // no success toast, the bell shows the saved state itself
    return await useApiCall(
      `${apiBasePath}/${id}/remind`,
      { method: 'put', body: { remind } },
      'pages.timetable.remind',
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

  const isAllowedToRemind = computed(() => {
    return $permissions.checkPermissionByRouteName('timetableRemind')
  })

  // the ids of the entries the user wants a reminder for
  const reminders = ref(new Set<number>())

  const loadReminders = async () => {
    // a logged out visitor has no reminders, and the route would refuse them
    if (!isAllowedToRemind.value) {
      return
    }
    const payload = await apiListReminders()
    // keep the known reminders when the request fails
    if (payload) {
      reminders.value = new Set(payload.timetableIds)
    }
  }

  const toggleReminder = async (id: number) => {
    const remind = !reminders.value.has(id)
    const success = await apiRemind(id, remind)
    if (!success) {
      return
    }
    // a new set, so the entries that read it update
    const next = new Set(reminders.value)
    if (remind) {
      next.add(id)
    } else {
      next.delete(id)
    }
    reminders.value = next
  }

  return {
    apiList,
    apiListReminders,
    apiCreate,
    apiUpdate,
    apiDelete,
    isAllowedToUpdate,
    isAllowedToDelete,
    isAllowedToAdd,
    isAllowedToRemind,
    reminders,
    loadReminders,
    toggleReminder,
  }
}

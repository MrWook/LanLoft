import useApiCall from '~/composables/utils/useApiCall'
import usePermissions from '~/composables/usePermissions'
import type { ListTimetablePayloadSchema } from '@repo/shared/src/api/gaming/timetable/listTimetable.schema'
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

  // The entries together with the starts of the tournaments, the pages tell them apart by their kind
  const apiList = async () => {
    return await useApiCall<ListTimetablePayloadSchema>(apiBasePath, {})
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

  const apiRemindTournament = async (id: number, remind: boolean) => {
    // no success toast, the bell shows the saved state itself
    return await useApiCall(
      `/gaming/tournaments/${id}/remind`,
      { method: remind ? 'put' : 'delete' },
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

  // the tournaments have a permission of their own, as their reminder is set on the tournament
  const isAllowedToRemindTournament = computed(() => {
    return $permissions.checkPermissionByRouteName('tournamentRemind')
  })

  // the list of the reminders is a route of its own, which a group may lack while it holds a remind permission
  const isAllowedToListReminders = computed(() => {
    return $permissions.checkPermissionByRouteName('timetableReminders')
  })

  // the ids of the entries and of the tournaments the user wants a reminder for
  const reminders = ref(new Set<number>())
  const tournamentReminders = ref(new Set<number>())

  const loadReminders = async () => {
    // a logged out visitor has no reminders, and the route would refuse them
    if (
      !isAllowedToListReminders.value ||
      (!isAllowedToRemind.value && !isAllowedToRemindTournament.value)
    ) {
      return
    }
    const payload = await apiListReminders()
    // keep the known reminders when the request fails
    if (payload) {
      reminders.value = new Set(payload.timetableIds)
      tournamentReminders.value = new Set(payload.tournamentIds)
    }
  }

  // a new set, so the entries that read it update
  const toggled = (
    current: ReadonlySet<number>,
    id: number,
    remind: boolean,
  ) => {
    const next = new Set(current)
    if (remind) {
      next.add(id)
    } else {
      next.delete(id)
    }
    return next
  }

  const toggleReminder = async (id: number) => {
    const remind = !reminders.value.has(id)
    const success = await apiRemind(id, remind)
    if (!success) {
      return
    }
    reminders.value = toggled(reminders.value, id, remind)
  }

  const toggleTournamentReminder = async (id: number) => {
    const remind = !tournamentReminders.value.has(id)
    const success = await apiRemindTournament(id, remind)
    if (!success) {
      return
    }
    tournamentReminders.value = toggled(tournamentReminders.value, id, remind)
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
    isAllowedToRemindTournament,
    reminders,
    tournamentReminders,
    loadReminders,
    toggleReminder,
    toggleTournamentReminder,
  }
}
